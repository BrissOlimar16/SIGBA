from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app import modelos
from app.asistencia.servicio import (
    auditar,
    beca_vigente,
    consentimiento_v1,
    registrar_intento,
)
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import (
    EnrollFacialOut,
    MensajeOut,
    RostroOut,
    VerificacionFacialOut,
)
from app.facial import motor, repositorio
from app.facial.motor import CalidadBajaError, LivenessError
from app.modelos import Rol

router = APIRouter(prefix="/api/facial", tags=["facial"])

ROLES = (Rol.superadmin, Rol.admin, Rol.cafeteria)


def _estudiante_activo(db: Session, estudiante_id: int) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None or not estudiante.activo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Estudiante no encontrado o inactivo",
        )
    return estudiante


def _cafeteria_de_verificacion(
    db: Session, usuario: modelos.Usuario, estudiante_id: int
) -> int:
    if usuario.cafeteria_id is not None:
        return usuario.cafeteria_id
    beca = beca_vigente(db, estudiante_id, None)
    if beca is not None:
        return beca.cafeteria_id
    cafeteria = db.query(modelos.Cafeteria).filter(modelos.Cafeteria.activa.is_(True)).first()
    if cafeteria is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cafetería no determinada para la verificación",
        )
    return cafeteria.id


@router.post("/enroll", response_model=EnrollFacialOut)
def enrollar_rostro(
    estudiante_id: int = Form(...),
    imagenes: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(*ROLES)),
) -> EnrollFacialOut:
    estudiante = _estudiante_activo(db, estudiante_id)
    consentimiento_v1(db, estudiante_id)

    try:
        contenidos = [imagen.file.read() for imagen in imagenes]
        enrolamiento = motor.enrolar(contenidos)
    except (CalidadBajaError, LivenessError) as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc))
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))

    duplicado = motor.buscar_duplicado(
        enrolamiento.embedding, repositorio.candidatos_duplicado(db, estudiante_id)
    )
    if duplicado is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"mensaje": "Rostro duplicado", "estudiante_id": duplicado},
        )

    repositorio.guardar(
        db,
        estudiante_id,
        enrolamiento.embedding,
        enrolamiento.calidad,
        usuario.id,
    )
    auditar(
        db,
        usuario.id,
        "enroll_facial",
        "rostros",
        estudiante_id,
        {
            "imagenes": len(imagenes),
            "calidad": enrolamiento.calidad,
            "liveness_score": enrolamiento.liveness_score,
            "version_modelo": motor.VERSION_MODELO,
            "matricula": estudiante.matricula,
        },
    )
    db.commit()
    return EnrollFacialOut(
        estudiante_id=estudiante_id,
        registros=1,
        version_modelo=motor.VERSION_MODELO,
        calidad=enrolamiento.calidad,
        mensaje="Rostro registrado",
    )


@router.post("/verify", response_model=VerificacionFacialOut)
def verificar_rostro(
    estudiante_id: int = Form(...),
    imagen: UploadFile = File(...),
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(*ROLES)),
) -> VerificacionFacialOut:
    _estudiante_activo(db, estudiante_id)
    consentimiento_v1(db, estudiante_id)
    cafeteria_id = _cafeteria_de_verificacion(db, usuario, estudiante_id)

    contenido = imagen.file.read()
    embeddings = repositorio.embeddings_de(db, estudiante_id)
    verificacion = motor.verificar(contenido, embeddings)
    registrar_intento(
        db,
        estudiante_id,
        cafeteria_id,
        verificacion.resultado,
        verificacion.similitud,
        verificacion.motivo,
    )
    auditar(
        db,
        usuario.id,
        "verificacion_facial",
        "intentos_verificacion",
        estudiante_id,
        {
            "resultado": verificacion.resultado.value,
            "similitud": verificacion.similitud,
            "motivo": verificacion.motivo,
        },
    )
    db.commit()
    return VerificacionFacialOut(
        estudiante_id=estudiante_id,
        resultado=verificacion.resultado,
        similitud=verificacion.similitud,
        liveness_score=verificacion.liveness_score,
        motivo=verificacion.motivo,
    )


@router.get("/rostros/{estudiante_id}", response_model=list[RostroOut])
def listar_rostros(
    estudiante_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(*ROLES)),
) -> list[modelos.Rostro]:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")
    return repositorio.listar(db, estudiante_id)


@router.delete("/rostros/{estudiante_id}", response_model=MensajeOut)
def borrar_rostros(
    estudiante_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(*ROLES)),
) -> MensajeOut:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")
    eliminados = repositorio.borrar(db, estudiante_id)
    auditar(
        db,
        usuario.id,
        "borrado_rostros",
        "rostros",
        estudiante_id,
        {"registros": eliminados, "matricula": estudiante.matricula},
    )
    db.commit()
    return MensajeOut(mensaje=f"Se eliminaron {eliminados} rostros")
