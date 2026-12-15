from dataclasses import dataclass, field
from datetime import date

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import modelos
from app.modelos import EstatusBeca, TipoAlerta


@dataclass
class ResultadoGeneracion:
    fecha: date
    tipo_servicio_id: int
    cafeteria_id: int | None = None
    faltas_creadas: int = 0
    alertas_creadas: int = 0
    becas_pendientes_baja: int = 0
    becas_actualizadas: list[int] = field(default_factory=list)


def periodo_para_fecha(db: Session, fecha: date) -> modelos.Periodo | None:
    return (
        db.query(modelos.Periodo)
        .filter(
            modelos.Periodo.activo.is_(True),
            modelos.Periodo.fecha_inicio <= fecha,
            modelos.Periodo.fecha_fin >= fecha,
        )
        .order_by(modelos.Periodo.id.desc())
        .first()
    )


def es_dia_inhabil(db: Session, periodo_id: int, fecha: date) -> bool:
    return (
        db.query(modelos.DiaInhabil.id)
        .filter(
            modelos.DiaInhabil.periodo_id == periodo_id,
            modelos.DiaInhabil.fecha_inicio <= fecha,
            modelos.DiaInhabil.fecha_fin >= fecha,
        )
        .first()
        is not None
    )


def _crear_alerta(db: Session, beca_id: int, tipo: TipoAlerta) -> bool:
    existente = (
        db.query(modelos.Alerta.id)
        .filter(
            modelos.Alerta.beca_id == beca_id,
            modelos.Alerta.tipo == tipo,
        )
        .first()
    )
    if existente is not None:
        return False
    db.add(modelos.Alerta(beca_id=beca_id, tipo=tipo))
    db.flush()
    return True


def contar_faltas_calificables(db: Session, beca_id: int) -> int:
    return int(
        db.query(func.count(modelos.Falta.id))
        .filter(
            modelos.Falta.beca_id == beca_id,
            modelos.Falta.anulada.is_(False),
            modelos.Falta.justificada.is_(False),
        )
        .scalar()
        or 0
    )


def generar_faltas(
    db: Session,
    fecha: date,
    tipo_servicio_id: int,
    cafeteria_id: int | None = None,
) -> ResultadoGeneracion:
    resultado = ResultadoGeneracion(
        fecha=fecha,
        tipo_servicio_id=tipo_servicio_id,
        cafeteria_id=cafeteria_id,
    )
    if fecha.weekday() >= 5:
        return resultado

    periodo = periodo_para_fecha(db, fecha)
    if periodo is None or es_dia_inhabil(db, periodo.id, fecha):
        return resultado

    tipo_servicio = db.get(modelos.TipoServicio, tipo_servicio_id)
    if tipo_servicio is None:
        raise ValueError("Tipo de servicio no encontrado")

    consulta_becas = db.query(modelos.Beca).filter(
        modelos.Beca.periodo_id == periodo.id,
        modelos.Beca.estatus == EstatusBeca.activa,
    )
    if cafeteria_id is not None:
        consulta_becas = consulta_becas.filter(modelos.Beca.cafeteria_id == cafeteria_id)
    becas = consulta_becas.all()
    for beca in becas:
        asistencia = (
            db.query(modelos.Asistencia.id)
            .filter(
                modelos.Asistencia.beca_id == beca.id,
                modelos.Asistencia.fecha == fecha,
                modelos.Asistencia.tipo_servicio_id == tipo_servicio_id,
            )
            .first()
        )
        if asistencia is not None:
            continue

        falta_existente = (
            db.query(modelos.Falta.id)
            .filter(
                modelos.Falta.beca_id == beca.id,
                modelos.Falta.fecha == fecha,
                modelos.Falta.tipo_servicio_id == tipo_servicio_id,
            )
            .first()
        )
        if falta_existente is None:
            try:
                with db.begin_nested():
                    db.add(
                        modelos.Falta(
                            beca_id=beca.id,
                            tipo_servicio_id=tipo_servicio_id,
                            fecha=fecha,
                        )
                    )
                    db.flush()
                resultado.faltas_creadas += 1
            except IntegrityError:
                pass

    db.flush()
    for beca in becas:
        total = contar_faltas_calificables(db, beca.id)
        if total >= periodo.umbral_alerta and _crear_alerta(db, beca.id, TipoAlerta.riesgo):
            resultado.alertas_creadas += 1
        if total >= periodo.max_faltas:
            if _crear_alerta(db, beca.id, TipoAlerta.baja):
                resultado.alertas_creadas += 1
            if beca.estatus == EstatusBeca.activa:
                beca.estatus = EstatusBeca.pendiente_baja
                resultado.becas_pendientes_baja += 1
                resultado.becas_actualizadas.append(beca.id)

    return resultado
