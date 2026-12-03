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


def _validar_destino(db: Session, periodo_id: int, cafeteria_id: int) -> modelos.PeriodoCafeteria:
    periodo = db.get(modelos.Periodo, periodo_id)
    if periodo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Periodo no encontrado")
    if not periodo.activo:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="El periodo está inactivo")

    cafeteria = db.get(modelos.Cafeteria, cafeteria_id)
    if cafeteria is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cafetería no encontrada")
    if not cafeteria.activa:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="La cafetería está inactiva")

    relacion = db.get(modelos.PeriodoCafeteria, (periodo_id, cafeteria_id))
    if relacion is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cafetería no configurada para el periodo",
        )
    return relacion


def _validar_estudiante_activo(db: Session, estudiante_id: int) -> modelos.Estudiante:
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    if estudiante is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Estudiante no encontrado")
    if not estudiante.activo:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="El estudiante está inactivo")
    return estudiante


def _beca_ocupada(db: Session, estudiante_id: int) -> modelos.Beca | None:
    return (
        db.query(modelos.Beca)
        .filter(
            modelos.Beca.estudiante_id == estudiante_id,
            modelos.Beca.estatus.in_(OCUPADOS),
        )
        .order_by(modelos.Beca.id.desc())
        .first()
    )


def _cancelar_beca(db: Session, beca: modelos.Beca, motivo: str) -> None:
    beca.estatus = EstatusBeca.cancelada
    beca.fecha_cancelacion = datetime.now(UTC)
    beca.motivo = motivo


def cancelar_becas_estudiante(
    db: Session, usuario_id: int, estudiante_id: int, motivo: str
) -> int:
    becas = (
        db.query(modelos.Beca)
        .filter(
            modelos.Beca.estudiante_id == estudiante_id,
            modelos.Beca.estatus.in_(OCUPADOS),
        )
        .all()
    )
    for beca in becas:
        _cancelar_beca(db, beca, motivo)
        auditar(
            db,
            usuario_id,
            "cancelacion_beca",
            "becas",
            beca.id,
            {
                "estudiante_id": estudiante_id,
                "motivo": motivo,
                "periodo_id": beca.periodo_id,
                "cafeteria_id": beca.cafeteria_id,
            },
        )
    return len(becas)


def cancelar_beca(
    db: Session, usuario_id: int, beca_id: int, motivo: str
) -> modelos.Beca:
    beca = db.get(modelos.Beca, beca_id)
    if beca is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Beca no encontrada")
    _cancelar_beca(db, beca, motivo)
    auditar(
        db,
        usuario_id,
        "cancelacion_beca",
        "becas",
        beca.id,
        {
            "estudiante_id": beca.estudiante_id,
            "motivo": motivo,
            "periodo_id": beca.periodo_id,
            "cafeteria_id": beca.cafeteria_id,
        },
    )
    return beca


def reasignar_beca(
    db: Session,
    usuario_id: int,
    estudiante_id: int,
    periodo_id: int,
    cafeteria_id: int,
) -> modelos.Beca:
    _validar_estudiante_activo(db, estudiante_id)
    relacion = _validar_destino(db, periodo_id, cafeteria_id)
    actual = _beca_ocupada(db, estudiante_id)
    misma_fila = (
        db.query(modelos.Beca)
        .filter(
            modelos.Beca.estudiante_id == estudiante_id,
            modelos.Beca.periodo_id == periodo_id,
        )
        .first()
    )
    ocupadas = int(
        db.query(func.count(modelos.Beca.id))
        .filter(
            modelos.Beca.periodo_id == periodo_id,
            modelos.Beca.cafeteria_id == cafeteria_id,
            modelos.Beca.estatus.in_(OCUPADOS),
            modelos.Beca.estudiante_id != estudiante_id,
            modelos.Beca.id != (misma_fila.id if misma_fila is not None else -1),
        )
        .scalar()
    )
    if ocupadas >= relacion.cupo:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No hay cupo disponible en la cafetería seleccionada. Se conservó la beca anterior.",
        )

    ahora = datetime.now(UTC)
    if actual is not None and (misma_fila is None or actual.id != misma_fila.id):
        _cancelar_beca(db, actual, "Reasignación de beca")
        auditar(
            db,
            usuario_id,
            "cancelacion_beca",
            "becas",
            actual.id,
            {
                "estudiante_id": estudiante_id,
                "motivo": "Reasignación de beca",
                "periodo_id": actual.periodo_id,
                "cafeteria_id": actual.cafeteria_id,
            },
        )

    if misma_fila is not None:
        destino = misma_fila
        destino.cafeteria_id = cafeteria_id
        destino.estatus = EstatusBeca.activa
        destino.fecha_activacion = ahora
        destino.fecha_cancelacion = None
        destino.motivo = None
        accion = "reasignacion_beca"
    else:
        destino = modelos.Beca(
            estudiante_id=estudiante_id,
            periodo_id=periodo_id,
            cafeteria_id=cafeteria_id,
            estatus=EstatusBeca.activa,
            fecha_activacion=ahora,
        )
        db.add(destino)
        db.flush()
        accion = "alta_beca"

    auditar(
        db,
        usuario_id,
        accion,
        "becas",
        destino.id,
        {
            "estudiante_id": estudiante_id,
            "periodo_id": periodo_id,
            "cafeteria_id": cafeteria_id,
        },
    )
    return destino


def promover_lista_espera(
    db: Session, usuario_id: int, entrada_id: int, cafeteria_id: int
) -> tuple[modelos.Beca, modelos.ListaEspera]:
    entrada = db.get(modelos.ListaEspera, entrada_id)
    if entrada is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entrada no encontrada")
    if entrada.estatus != EstatusLista.esperando:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="La entrada ya no está en lista de espera",
        )

    estudiante = None
    if entrada.matricula:
        estudiante = (
            db.query(modelos.Estudiante)
            .filter(modelos.Estudiante.matricula == entrada.matricula)
            .first()
        )
    if estudiante is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No se encontró al alumno de la entrada en lista de espera",
        )
    if not estudiante.activo:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="El alumno de la entrada está inactivo",
        )

    relacion = _validar_destino(db, entrada.periodo_id, cafeteria_id)
    ocupadas = int(
        db.query(func.count(modelos.Beca.id))
        .filter(
            modelos.Beca.periodo_id == entrada.periodo_id,
            modelos.Beca.cafeteria_id == cafeteria_id,
            modelos.Beca.estatus.in_(OCUPADOS),
        )
        .scalar()
    )
    if ocupadas >= relacion.cupo:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cupo lleno")

    misma_fila = (
        db.query(modelos.Beca)
        .filter(
            modelos.Beca.estudiante_id == estudiante.id,
            modelos.Beca.periodo_id == entrada.periodo_id,
        )
        .first()
    )
    if misma_fila is not None and misma_fila.estatus in OCUPADOS:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="El alumno ya tiene beca en ese periodo",
        )
    if misma_fila is not None:
        beca = misma_fila
        beca.cafeteria_id = cafeteria_id
        beca.estatus = EstatusBeca.activa
        beca.fecha_activacion = datetime.now(UTC)
        beca.fecha_cancelacion = None
        beca.motivo = None
    else:
        beca = modelos.Beca(
            estudiante_id=estudiante.id,
            periodo_id=entrada.periodo_id,
            cafeteria_id=cafeteria_id,
            estatus=EstatusBeca.activa,
            fecha_activacion=datetime.now(UTC),
        )
        db.add(beca)
    db.flush()

    entrada.estatus = EstatusLista.promovido
    auditar(
        db,
        usuario_id,
        "promocion_lista_espera",
        "becas",
        beca.id,
        {
            "entrada_id": entrada.id,
            "estudiante_id": estudiante.id,
            "periodo_id": entrada.periodo_id,
            "cafeteria_id": cafeteria_id,
        },
    )
    return beca, entrada


def crear_beca(db: Session, usuario_id: int, datos: BecaCreate) -> modelos.Beca:
    """Crea y audita una beca sin hacer commit. Lanza `CupoLleno` si no hay cupo."""
    estudiante = _validar_estudiante_activo(db, datos.estudiante_id)
    relacion = _validar_destino(db, datos.periodo_id, datos.cafeteria_id)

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
