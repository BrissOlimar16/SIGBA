from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import modelos
from app import repositorio_universidad as universidad
from app.asistencia.servicio import beca_vigente
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import (
    BajaRequest,
    ConsentimientoCreate,
    ConsentimientoOut,
    CredencialCreate,
    EstudianteCreate,
    EstudianteExternoOut,
    EstudianteOut,
    EstudianteUpdate,
    ResolverCredencialOut,
)
from app.facial import repositorio as repositorio_facial
from app.modelos import OrigenRegistro, Rol, TipoCredencial

router = APIRouter(prefix="/api/estudiantes", tags=["estudiantes"])


def _audit(db: Session, usuario_id: int, accion: str, estudiante_id: int, detalle: dict) -> None:
    db.add(
        modelos.Auditoria(
            usuario_id=usuario_id,
            accion=accion,
            entidad="estudiantes",
            entidad_id=estudiante_id,
            detalle=detalle,
        )
    )


def _borrar_rostros(db: Session, usuario_id: int, estudiante_id: int, motivo: str) -> None:
    eliminados = repositorio_facial.borrar(db, estudiante_id)
    db.add(
        modelos.Auditoria(
            usuario_id=usuario_id,
            accion="borrado_rostros",
            entidad="rostros",
            entidad_id=estudiante_id,
            detalle={"motivo": motivo, "registros": eliminados},
        )
    )


def _validar_codigo_lector(db: Session, codigo: str, estudiante_id: int | None = None) -> None:
    estudiantes = db.query(modelos.Estudiante).filter(
        modelos.Estudiante.codigo_lector == codigo,
        modelos.Estudiante.activo.is_(True),
    )
    credenciales = db.query(modelos.Credencial).filter(
        modelos.Credencial.codigo_lector == codigo,
        modelos.Credencial.activa.is_(True),
    )
    if estudiante_id is not None:
        estudiantes = estudiantes.filter(modelos.Estudiante.id != estudiante_id)
    if estudiantes.first() is not None or credenciales.first() is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Código de lector ya asignado")


def _activar_credencial(
    db: Session,
    estudiante: modelos.Estudiante,
    datos: CredencialCreate,
) -> None:
    _validar_codigo_lector(db, datos.codigo_lector, estudiante.id)
    db.query(modelos.Credencial).filter(
        modelos.Credencial.estudiante_id == estudiante.id,
        modelos.Credencial.activa.is_(True),
    ).update(
        {
            modelos.Credencial.activa: False,
            modelos.Credencial.desactivada_en: datetime.now(UTC),
        },
        synchronize_session=False,
    )
    db.add(
        modelos.Credencial(
            estudiante_id=estudiante.id,
            codigo_lector=datos.codigo_lector,
            tipo=datos.tipo,
        )
    )
    estudiante.codigo_lector = datos.codigo_lector


@router.get("/resolver-credencial", response_model=ResolverCredencialOut)
def resolver_credencial(
    codigo: str,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> ResolverCredencialOut:
    if len(codigo) != 10 or not codigo.isdigit():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Credencial no encontrada")

    credencial = (
        db.query(modelos.Credencial)
        .filter(
            modelos.Credencial.codigo_lector == codigo,
            modelos.Credencial.activa.is_(True),
        )
        .first()
    )
    if credencial is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Credencial no encontrada")

    estudiante = db.get(modelos.Estudiante, credencial.estudiante_id)
    if estudiante is None or not estudiante.activo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no activo")

    beca = beca_vigente(db, estudiante.id, usuario.cafeteria_id)
    if beca is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "mensaje": "Sin beca vigente para el periodo/cafetería",
                "estudiante_id": estudiante.id,
                "cafeteria_id": usuario.cafeteria_id,
                "codigo_lector": codigo,
            },
        )
    cafeteria = db.get(modelos.Cafeteria, beca.cafeteria_id)
    if cafeteria is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cafetería de la beca no encontrada",
        )

    nombre_completo = " ".join(
        parte for parte in (estudiante.nombres, estudiante.apellidos) if parte
    )
    return ResolverCredencialOut(
        estudiante_id=estudiante.id,
        matricula=estudiante.matricula,
        nombre_completo=nombre_completo,
        codigo_lector=codigo,
        activo=estudiante.activo,
        beca_id=beca.id,
        cafeteria_id=cafeteria.id,
        cafeteria_nombre=cafeteria.nombre,
        mensaje="Credencial válida",
    )


@router.get("", response_model=list[EstudianteOut])
def listar_estudiantes(
    matricula: str | None = None,
    codigo_lector: str | None = None,
    activo: bool | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.Estudiante]:
    consulta = db.query(modelos.Estudiante)
    if matricula:
        consulta = consulta.filter(modelos.Estudiante.matricula.ilike(f"%{matricula}%"))
    if codigo_lector:
        consulta = consulta.filter(modelos.Estudiante.codigo_lector == codigo_lector)
    if activo is not None:
        consulta = consulta.filter(modelos.Estudiante.activo.is_(activo))
    return consulta.order_by(modelos.Estudiante.apellidos, modelos.Estudiante.nombres).all()


@router.get("/externos", response_model=list[EstudianteExternoOut])
def buscar_estudiantes_externos(
    matricula: str | None = None,
    nombres: str | None = None,
    licenciatura_codigo: str | None = None,
    periodo_codigo: str | None = None,
    limite: int = 50,
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> list[dict]:
    return universidad.listar_alumnos(
        matricula=matricula,
        nombres=nombres,
        licenciatura_codigo=licenciatura_codigo,
        periodo_codigo=periodo_codigo,
        limite=max(1, min(limite, 200)),
    )


@router.get("/{estudiante_id}", response_model=EstudianteOut)
def obtener_estudiante(
    estudiante_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")
    return estudiante


@router.post("", response_model=EstudianteOut, status_code=status.HTTP_201_CREATED)
def crear_estudiante(
    datos: EstudianteCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Estudiante:
    existe = db.query(modelos.Estudiante).filter(modelos.Estudiante.matricula == datos.matricula).first()
    if existe is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Matrícula ya registrada")

    if datos.codigo_lector:
        _validar_codigo_lector(db, datos.codigo_lector)

    estudiante = modelos.Estudiante(
        matricula=datos.matricula,
        nombres=datos.nombres,
        apellidos=datos.apellidos,
        carrera_codigo=datos.carrera_codigo,
        carrera_nombre=datos.carrera_nombre,
        contacto=datos.contacto,
        codigo_lector=datos.codigo_lector,
        origen=OrigenRegistro.manual,
    )
    db.add(estudiante)
    db.flush()

    if datos.codigo_lector:
        db.add(
            modelos.Credencial(
                estudiante_id=estudiante.id,
                codigo_lector=datos.codigo_lector,
                tipo=TipoCredencial.ficha,
            )
        )
    _audit(db, usuario.id, "alta", estudiante.id, {"matricula": estudiante.matricula})
    db.commit()
    return estudiante


@router.post("/importar", response_model=EstudianteOut)
def importar_estudiante(
    matricula: str,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Estudiante:
    externo = universidad.buscar_alumno(matricula)
    if externo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alumno no encontrado en el snapshot")
    if externo["tipo_persona"] == "T1":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="T1 no es alumno")

    estudiante = (
        db.query(modelos.Estudiante)
        .filter(modelos.Estudiante.matricula == externo["matricula"])
        .first()
    )
    if estudiante is None:
        estudiante = modelos.Estudiante(matricula=externo["matricula"])
        db.add(estudiante)

    estudiante.nombres = externo["nombres"]
    estudiante.carrera_codigo = externo["licenciatura_codigo"]
    estudiante.carrera_nombre = externo.get("carrera_nombre")
    estudiante.origen = OrigenRegistro.externo
    estudiante.verificado_externo = True
    db.flush()

    _audit(
        db,
        usuario.id,
        "importacion_externa",
        estudiante.id,
        {"matricula": estudiante.matricula, "carrera_codigo": estudiante.carrera_codigo},
    )
    db.commit()
    return estudiante


@router.patch("/{estudiante_id}", response_model=EstudianteOut)
def actualizar_estudiante(
    estudiante_id: int,
    datos: EstudianteUpdate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")

    cambios = datos.model_dump(exclude_unset=True)
    for campo, valor in cambios.items():
        setattr(estudiante, campo, valor)
    if cambios.get("activo") is False:
        _borrar_rostros(db, usuario.id, estudiante_id, "baja por edición")
    _audit(db, usuario.id, "edicion", estudiante.id, {"campos": sorted(cambios)})
    db.commit()
    return estudiante


@router.post("/{estudiante_id}/baja", response_model=EstudianteOut)
def dar_baja_estudiante(
    estudiante_id: int,
    datos: BajaRequest,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")

    estudiante.activo = False
    _borrar_rostros(db, usuario.id, estudiante_id, datos.motivo)
    _audit(db, usuario.id, "baja", estudiante.id, {"motivo": datos.motivo})
    db.commit()
    return estudiante


@router.post("/{estudiante_id}/reactivar", response_model=EstudianteOut)
def reactivar_estudiante(
    estudiante_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")

    estudiante.activo = True
    _audit(db, usuario.id, "reactivacion", estudiante.id, {})
    db.commit()
    return estudiante


@router.post("/{estudiante_id}/credenciales", response_model=EstudianteOut)
def registrar_credencial(
    estudiante_id: int,
    datos: CredencialCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")

    _activar_credencial(db, estudiante, datos)
    _audit(
        db,
        usuario.id,
        "credencial",
        estudiante.id,
        {"codigo_lector": datos.codigo_lector, "tipo": datos.tipo.value},
    )
    db.commit()
    return estudiante


@router.post("/{estudiante_id}/consentimiento", response_model=ConsentimientoOut)
def registrar_consentimiento(
    estudiante_id: int,
    datos: ConsentimientoCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> modelos.Consentimiento:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")

    consentimiento = (
        db.query(modelos.Consentimiento)
        .filter(
            modelos.Consentimiento.estudiante_id == estudiante_id,
            modelos.Consentimiento.version_politica == datos.version_politica,
        )
        .first()
    )
    if consentimiento is None:
        consentimiento = modelos.Consentimiento(
            estudiante_id=estudiante_id,
            version_politica=datos.version_politica,
        )
        db.add(consentimiento)

    consentimiento.aceptado = datos.aceptado
    consentimiento.fecha_aceptacion = datetime.now(UTC) if datos.aceptado else None
    db.flush()
    if not datos.aceptado:
        _borrar_rostros(db, usuario.id, estudiante_id, "revocación de consentimiento")
    _audit(
        db,
        usuario.id,
        "consentimiento",
        estudiante.id,
        {"aceptado": datos.aceptado, "version": datos.version_politica},
    )
    db.commit()
    return consentimiento


@router.get("/{estudiante_id}/consentimiento", response_model=ConsentimientoOut)
def obtener_consentimiento(
    estudiante_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> modelos.Consentimiento:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")

    consentimiento = (
        db.query(modelos.Consentimiento)
        .filter(modelos.Consentimiento.estudiante_id == estudiante_id)
        .order_by(modelos.Consentimiento.id.desc())
        .first()
    )
    if consentimiento is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consentimiento no encontrado")
    return consentimiento
