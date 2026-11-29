from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app import modelos
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import (
    BecaCreate,
    BecaOut,
    ListaEsperaCreate,
    ListaEsperaOut,
    ListaEsperaUpdate,
)
from app.modelos import EstatusBeca, EstatusLista, Rol

router = APIRouter(prefix="/api", tags=["becas"])

OCUPADOS = (EstatusBeca.activa, EstatusBeca.pendiente_baja)


def _audit(db: Session, usuario_id: int, accion: str, entidad: str, entidad_id: int, detalle: dict) -> None:
    db.add(
        modelos.Auditoria(
            usuario_id=usuario_id,
            accion=accion,
            entidad=entidad,
            entidad_id=entidad_id,
            detalle=detalle,
        )
    )


def _siguiente_posicion(db: Session, periodo_id: int) -> int:
    maxima = (
        db.query(func.coalesce(func.max(modelos.ListaEspera.posicion), 0))
        .filter(modelos.ListaEspera.periodo_id == periodo_id)
        .scalar()
    )
    return int(maxima) + 1


@router.post("/becas", response_model=BecaOut, status_code=status.HTTP_201_CREATED)
def crear_beca(
    datos: BecaCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Beca:
    estudiante = db.get(modelos.Estudiante, datos.estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")
    if not estudiante.activo:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="El estudiante está inactivo")

    periodo = db.get(modelos.Periodo, datos.periodo_id)
    if periodo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Periodo no encontrado")
    if not periodo.activo:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="El periodo está inactivo")

    cafeteria = db.get(modelos.Cafeteria, datos.cafeteria_id)
    if cafeteria is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cafetería no encontrada")
    if not cafeteria.activa:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="La cafetería está inactiva")

    relacion = db.get(modelos.PeriodoCafeteria, (datos.periodo_id, datos.cafeteria_id))
    if relacion is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cafetería no configurada para el periodo",
        )

    existe = (
        db.query(modelos.Beca)
        .filter(
            modelos.Beca.estudiante_id == datos.estudiante_id,
            modelos.Beca.periodo_id == datos.periodo_id,
        )
        .first()
    )
    if existe is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="El alumno ya tiene beca en ese periodo")

    ocupadas = (
        db.query(func.count(modelos.Beca.id))
        .filter(
            modelos.Beca.periodo_id == datos.periodo_id,
            modelos.Beca.cafeteria_id == datos.cafeteria_id,
            modelos.Beca.estatus.in_(OCUPADOS),
        )
        .scalar()
    )
    if int(ocupadas) >= relacion.cupo:
        entrada = modelos.ListaEspera(
            periodo_id=datos.periodo_id,
            nombres=estudiante.nombres,
            apellidos=estudiante.apellidos,
            matricula=estudiante.matricula,
            contacto=estudiante.contacto,
            posicion=_siguiente_posicion(db, datos.periodo_id),
            estatus=EstatusLista.esperando,
        )
        db.add(entrada)
        db.flush()
        _audit(
            db,
            usuario.id,
            "lista_espera",
            "lista_espera",
            entrada.id,
            {"periodo_id": datos.periodo_id, "matricula": estudiante.matricula},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"mensaje": "Cupo lleno", "lista_espera_id": entrada.id},
        )

    beca = modelos.Beca(
        estudiante_id=datos.estudiante_id,
        periodo_id=datos.periodo_id,
        cafeteria_id=datos.cafeteria_id,
        estatus=datos.estatus,
        fecha_activacion=datetime.now(UTC) if datos.estatus == EstatusBeca.activa else None,
    )
    db.add(beca)
    db.flush()
    _audit(
        db,
        usuario.id,
        "alta_beca",
        "becas",
        beca.id,
        {
            "estudiante_id": beca.estudiante_id,
            "periodo_id": beca.periodo_id,
            "cafeteria_id": beca.cafeteria_id,
        },
    )
    db.commit()
    return beca


@router.get("/becas", response_model=list[BecaOut])
def listar_becas(
    periodo_id: int | None = None,
    cafeteria_id: int | None = None,
    estatus: EstatusBeca | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.Beca]:
    consulta = db.query(modelos.Beca)
    if usuario.rol == Rol.cafeteria:
        consulta = consulta.filter(modelos.Beca.cafeteria_id == usuario.cafeteria_id)
    if periodo_id is not None:
        consulta = consulta.filter(modelos.Beca.periodo_id == periodo_id)
    if cafeteria_id is not None:
        consulta = consulta.filter(modelos.Beca.cafeteria_id == cafeteria_id)
    if estatus is not None:
        consulta = consulta.filter(modelos.Beca.estatus == estatus)
    return consulta.order_by(modelos.Beca.id).all()


@router.post("/lista-espera", response_model=ListaEsperaOut, status_code=status.HTTP_201_CREATED)
def crear_lista_espera(
    datos: ListaEsperaCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.ListaEspera:
    periodo = db.get(modelos.Periodo, datos.periodo_id)
    if periodo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Periodo no encontrado")

    entrada = modelos.ListaEspera(**datos.model_dump())
    db.add(entrada)
    db.flush()
    _audit(db, usuario.id, "lista_espera", "lista_espera", entrada.id, {"periodo_id": datos.periodo_id})
    db.commit()
    return entrada


@router.get("/lista-espera", response_model=list[ListaEsperaOut])
def listar_lista_espera(
    periodo_id: int | None = None,
    estatus: EstatusLista | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> list[modelos.ListaEspera]:
    consulta = db.query(modelos.ListaEspera)
    if periodo_id is not None:
        consulta = consulta.filter(modelos.ListaEspera.periodo_id == periodo_id)
    if estatus is not None:
        consulta = consulta.filter(modelos.ListaEspera.estatus == estatus)
    return consulta.order_by(modelos.ListaEspera.posicion, modelos.ListaEspera.id).all()


@router.patch("/lista-espera/{entrada_id}", response_model=ListaEsperaOut)
def actualizar_lista_espera(
    entrada_id: int,
    datos: ListaEsperaUpdate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.ListaEspera:
    entrada = db.get(modelos.ListaEspera, entrada_id)
    if entrada is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entrada no encontrada")

    cambios = datos.model_dump(exclude_unset=True)
    for campo, valor in cambios.items():
        setattr(entrada, campo, valor)
    _audit(db, usuario.id, "edicion_lista_espera", "lista_espera", entrada.id, {"campos": sorted(cambios)})
    db.commit()
    return entrada
