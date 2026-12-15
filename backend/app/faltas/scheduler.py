import logging
import os
import sys
from datetime import date, datetime, time, timedelta

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy.orm import Session

from app import modelos
from app.config import settings
from app.database import SessionLocal
from app.faltas.servicio import generar_faltas

logger = logging.getLogger(__name__)

HORARIOS_RESPALDO = {
    modelos.NombreServicio.desayuno: time(12, 5),
    modelos.NombreServicio.comida: time(15, 35),
}


def _hora_cierre(hora_fin: time) -> time:
    cierre = datetime.combine(date.today(), hora_fin) + timedelta(minutes=5)
    return cierre.time()


def ejecutar_generacion(
    tipo_servicio_id: int,
    cafeteria_id: int | None = None,
    nombre: str | None = None,
) -> None:
    with SessionLocal() as db:
        try:
            resultado = generar_faltas(db, date.today(), tipo_servicio_id, cafeteria_id)
            db.commit()
            logger.info(
                "Faltas %s cafetería=%s: creadas=%s alertas=%s pendientes_baja=%s",
                nombre or tipo_servicio_id,
                cafeteria_id,
                resultado.faltas_creadas,
                resultado.alertas_creadas,
                resultado.becas_pendientes_baja,
            )
        except Exception:
            db.rollback()
            logger.exception(
                "Error al generar faltas de %s cafetería=%s",
                nombre or tipo_servicio_id,
                cafeteria_id,
            )


def _trabajos(db: Session) -> list[tuple[int, int | None, str, time]]:
    horarios = (
        db.query(modelos.HorarioCafeteria, modelos.TipoServicio)
        .join(
            modelos.TipoServicio,
            modelos.TipoServicio.id == modelos.HorarioCafeteria.tipo_servicio_id,
        )
        .all()
    )
    if horarios:
        return [
            (
                tipo.id,
                horario.cafeteria_id,
                f"{tipo.nombre.value}-cafeteria-{horario.cafeteria_id}",
                _hora_cierre(horario.hora_fin),
            )
            for horario, tipo in horarios
        ]

    tipos = db.query(modelos.TipoServicio).all()
    return [
        (
            tipo.id,
            None,
            tipo.nombre.value,
            _hora_cierre(tipo.hora_fin),
        )
        for tipo in tipos
    ]


def crear_scheduler() -> BackgroundScheduler:
    scheduler = BackgroundScheduler(timezone=settings.tz)
    with SessionLocal() as db:
        trabajos = _trabajos(db)
    for tipo_servicio_id, cafeteria_id, nombre, hora in trabajos:
        scheduler.add_job(
            ejecutar_generacion,
            CronTrigger(
                day_of_week="mon-fri",
                hour=hora.hour,
                minute=hora.minute,
                timezone=settings.tz,
            ),
            args=[tipo_servicio_id, cafeteria_id, nombre],
            id=f"faltas-{tipo_servicio_id}-{cafeteria_id or 'global'}",
            replace_existing=True,
            coalesce=True,
            max_instances=1,
        )
    return scheduler


def scheduler_habilitado() -> bool:
    if not settings.scheduler_enabled:
        return False
    if os.getenv("PYTEST_CURRENT_TEST") is not None:
        return False
    return "pytest" not in sys.modules
