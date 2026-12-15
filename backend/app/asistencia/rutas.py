from datetime import date, timedelta
from typing import Literal

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import modelos
from app.asistencia import servicio
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import AsistenciaOut, IntentoVerificacionOut
from app.facial import motor, repositorio
from app.modelos import (
    MetodoIdentificacion,
    OrigenAsistencia,
    ResultadoVerificacion,
    Rol,
)

router = APIRouter(prefix="/api/asistencia", tags=["asistencia"])

ROLES = (Rol.superadmin, Rol.admin, Rol.cafeteria)
METODOS = Literal["credencial", "matricula_manual", "rostro"]


def _estudiante_activo(db: Session, estudiante_id: int) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None or not estudiante.activo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Estudiante no encontrado o inactivo",
        )
    return estudiante


def _cafeteria(
    db: Session, usuario: modelos.Usuario, cafeteria_id: int | None
) -> modelos.Cafeteria:
    destino = servicio.cafeteria_para(usuario, cafeteria_id)
    if destino is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cafetería requerida",
        )
    cafeteria = db.get(modelos.Cafeteria, destino)
    if cafeteria is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cafetería no encontrada")
    if not cafeteria.activa:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="La cafetería está inactiva")
    return cafeteria


def _servicio(db: Session, tipo_servicio_id: int) -> modelos.TipoServicio:
    tipo_servicio = db.get(modelos.TipoServicio, tipo_servicio_id)
    if tipo_servicio is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tipo de servicio no encontrado",
        )
    return tipo_servicio


def _credencial(db: Session, estudiante_id: int, codigo: str | None) -> None:
    if codigo is None or len(codigo) != 10 or not codigo.isdigit():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Código de lector inválido",
        )
    credencial = (
        db.query(modelos.Credencial)
        .filter(
            modelos.Credencial.estudiante_id == estudiante_id,
            modelos.Credencial.codigo_lector == codigo,
            modelos.Credencial.activa.is_(True),
        )
        .first()
    )
    if credencial is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Credencial no encontrada")


def _matricula(estudiante: modelos.Estudiante, matricula: str | None) -> None:
    if not matricula or matricula != estudiante.matricula:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Matrícula manual no coincide",
        )


def _rostro(
    db: Session,
    estudiante: modelos.Estudiante,
    cafeteria_id: int,
    imagen: UploadFile | None,
) -> tuple[float | None, float | None]:
    servicio.consentimiento_v1(db, estudiante.id)
    if imagen is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Imagen requerida para verificación facial",
        )
    embeddings = repositorio.embeddings_de(db, estudiante.id)
    if not embeddings:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="El estudiante no tiene rostro enrolado",
        )
    verificacion = motor.verificar(imagen.file.read(), embeddings)
    servicio.registrar_intento(
        db,
        estudiante.id,
        cafeteria_id,
        verificacion.resultado,
        verificacion.similitud,
        verificacion.motivo,
    )
    db.commit()
    if verificacion.resultado != modelos.ResultadoVerificacion.exitoso:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "mensaje": "Verificación facial fallida",
                "resultado": verificacion.resultado.value,
                "similitud": verificacion.similitud,
                "motivo": verificacion.motivo,
            },
        )
    return verificacion.similitud, verificacion.liveness_score


def _guardar(
    db: Session,
    usuario: modelos.Usuario,
    beca: modelos.Beca,
    cafeteria_id: int,
    tipo_servicio_id: int,
    metodo: MetodoIdentificacion,
    origen: OrigenAsistencia,
    similitud: float | None,
    liveness_score: float | None,
    motivo: str | None,
) -> modelos.Asistencia:
    registro = modelos.Asistencia(
        beca_id=beca.id,
        cafeteria_id=cafeteria_id,
        tipo_servicio_id=tipo_servicio_id,
        fecha=date.today(),
        similitud=similitud,
        liveness_score=liveness_score,
        metodo_identificacion=metodo,
        origen=origen,
        motivo=motivo,
        registrado_por=usuario.id,
    )
    try:
        with db.begin_nested():
            db.add(registro)
            db.flush()
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Asistencia duplicada para la beca, fecha y tipo de servicio",
        )
    servicio.auditar(
        db,
        usuario.id,
        "registro_asistencia",
        "asistencias",
        registro.id,
        {
            "beca_id": beca.id,
            "metodo": metodo.value,
            "origen": origen.value,
            "motivo": motivo,
        },
    )
    db.commit()
    return registro


@router.post("/registrar", response_model=AsistenciaOut, status_code=status.HTTP_201_CREATED)
def registrar_asistencia(
    estudiante_id: int = Form(...),
    tipo_servicio_id: int = Form(...),
    metodo: METODOS = Form(...),
    imagen: UploadFile | None = File(None),
    codigo_lector: str | None = Form(None),
    matricula_manual: str | None = Form(None),
    motivo: str | None = Form(None),
    cafeteria_id: int | None = Form(None),
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(*ROLES)),
) -> modelos.Asistencia:
    estudiante = _estudiante_activo(db, estudiante_id)
    cafeteria = _cafeteria(db, usuario, cafeteria_id)
    tipo_servicio = _servicio(db, tipo_servicio_id)
    servicio.exigir_horario(db, cafeteria.id, tipo_servicio.id)
    beca = servicio.exigir_beca_vigente(db, estudiante_id, cafeteria.id, codigo_lector)

    similitud: float | None = None
    liveness_score: float | None = None
    if metodo == "credencial":
        _credencial(db, estudiante_id, codigo_lector)
    elif metodo == "matricula_manual":
        _matricula(estudiante, matricula_manual)
    else:
        similitud, liveness_score = _rostro(db, estudiante, cafeteria.id, imagen)

    return _guardar(
        db,
        usuario,
        beca,
        cafeteria.id,
        tipo_servicio_id,
        MetodoIdentificacion(metodo),
        OrigenAsistencia.normal,
        similitud,
        liveness_score,
        motivo,
    )


@router.post("/contingencia", response_model=AsistenciaOut, status_code=status.HTTP_201_CREATED)
def registrar_contingencia(
    estudiante_id: int = Form(...),
    tipo_servicio_id: int = Form(...),
    metodo: METODOS = Form(...),
    motivo: str = Form(..., min_length=1, max_length=300),
    codigo_lector: str | None = Form(None),
    matricula_manual: str | None = Form(None),
    cafeteria_id: int | None = Form(None),
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(*ROLES)),
) -> modelos.Asistencia:
    if metodo == "rostro":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="La contingencia no permite biometría",
        )
    estudiante = _estudiante_activo(db, estudiante_id)
    cafeteria = _cafeteria(db, usuario, cafeteria_id)
    tipo_servicio = _servicio(db, tipo_servicio_id)
    servicio.exigir_horario(db, cafeteria.id, tipo_servicio.id)
    beca = servicio.exigir_beca_vigente(db, estudiante_id, cafeteria.id, codigo_lector)

    if metodo == "credencial":
        _credencial(db, estudiante_id, codigo_lector)
    else:
        _matricula(estudiante, matricula_manual)

    return _guardar(
        db,
        usuario,
        beca,
        cafeteria.id,
        tipo_servicio_id,
        MetodoIdentificacion(metodo),
        OrigenAsistencia.contingencia,
        None,
        None,
        motivo,
    )


@router.get("", response_model=list[AsistenciaOut])
def listar_asistencia(
    fecha: date | None = None,
    beca_id: int | None = None,
    cafeteria_id: int | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(*ROLES)),
) -> list[modelos.Asistencia]:
    consulta = db.query(modelos.Asistencia)
    if usuario.rol == Rol.cafeteria:
        consulta = consulta.filter(modelos.Asistencia.cafeteria_id == usuario.cafeteria_id)
    if fecha is not None:
        consulta = consulta.filter(modelos.Asistencia.fecha == fecha)
    if beca_id is not None:
        consulta = consulta.filter(modelos.Asistencia.beca_id == beca_id)
    if cafeteria_id is not None:
        consulta = consulta.filter(modelos.Asistencia.cafeteria_id == cafeteria_id)
    return consulta.order_by(modelos.Asistencia.fecha_hora.desc(), modelos.Asistencia.id.desc()).all()


@router.get("/intentos", response_model=list[IntentoVerificacionOut])
def listar_intentos_verificacion(
    estudiante_id: int | None = None,
    cafeteria_id: int | None = None,
    resultado: ResultadoVerificacion | None = None,
    fecha_desde: date | None = None,
    fecha_hasta: date | None = None,
    limite: int = Query(default=200, ge=1, le=500),
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(*ROLES)),
) -> list[modelos.IntentoVerificacion]:
    consulta = db.query(modelos.IntentoVerificacion)
    if usuario.rol == Rol.cafeteria:
        consulta = consulta.filter(
            modelos.IntentoVerificacion.cafeteria_id == usuario.cafeteria_id
        )
    if estudiante_id is not None:
        consulta = consulta.filter(modelos.IntentoVerificacion.estudiante_id == estudiante_id)
    if cafeteria_id is not None:
        consulta = consulta.filter(modelos.IntentoVerificacion.cafeteria_id == cafeteria_id)
    if resultado is not None:
        consulta = consulta.filter(modelos.IntentoVerificacion.resultado == resultado)
    if fecha_desde is not None:
        consulta = consulta.filter(modelos.IntentoVerificacion.fecha_hora >= fecha_desde)
    if fecha_hasta is not None:
        consulta = consulta.filter(
            modelos.IntentoVerificacion.fecha_hora < fecha_hasta + timedelta(days=1)
        )
    return (
        consulta.order_by(
            modelos.IntentoVerificacion.fecha_hora.desc(),
            modelos.IntentoVerificacion.id.desc(),
        )
        .limit(limite)
        .all()
    )
