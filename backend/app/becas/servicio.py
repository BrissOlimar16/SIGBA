from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app import modelos
from app.esquemas import BecaCreate
from app.modelos import EstatusBeca, EstatusLista

OCUPADOS = (EstatusBeca.activa, EstatusBeca.pendiente_baja)


class CupoLleno(Exception):
    def __init__(self, lista_espera_id: int) -> None:
        self.lista_espera_id = lista_espera_id
        super().__init__("Cupo lleno")


def auditar(
    db: Session, usuario_id: int, accion: str, entidad: str, entidad_id: int, detalle: dict
) -> None:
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


def crear_beca(db: Session, usuario_id: int, datos: BecaCreate) -> modelos.Beca:
    """Crea y audita una beca sin hacer commit. Lanza `CupoLleno` si no hay cupo."""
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
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="El alumno ya tiene beca en ese periodo",
        )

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
        auditar(
            db,
            usuario_id,
            "lista_espera",
            "lista_espera",
            entrada.id,
            {"periodo_id": datos.periodo_id, "matricula": estudiante.matricula},
        )
        raise CupoLleno(entrada.id)

    beca = modelos.Beca(
        estudiante_id=datos.estudiante_id,
        periodo_id=datos.periodo_id,
        cafeteria_id=datos.cafeteria_id,
        estatus=datos.estatus,
        fecha_activacion=datetime.now(UTC) if datos.estatus == EstatusBeca.activa else None,
    )
    db.add(beca)
    db.flush()
    auditar(
        db,
        usuario_id,
        "alta_beca",
        "becas",
        beca.id,
        {
            "estudiante_id": beca.estudiante_id,
            "periodo_id": beca.periodo_id,
            "cafeteria_id": beca.cafeteria_id,
        },
    )
    return beca
