from datetime import date, datetime, time
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app import modelos
from app.config import settings
from app.modelos import EstatusBeca, Rol


def cafeteria_para(usuario: modelos.Usuario, cafeteria_id: int | None) -> int | None:
    if usuario.rol == Rol.cafeteria:
        return usuario.cafeteria_id
    if cafeteria_id is not None:
        return cafeteria_id
    return usuario.cafeteria_id


def beca_vigente(db: Session, estudiante_id: int, cafeteria_id: int | None) -> modelos.Beca | None:
    hoy = date.today()
    consulta = (
        db.query(modelos.Beca)
        .join(modelos.Periodo)
        .filter(
            modelos.Beca.estudiante_id == estudiante_id,
            modelos.Beca.estatus == EstatusBeca.activa,
            modelos.Periodo.activo.is_(True),
            modelos.Periodo.fecha_inicio <= hoy,
            modelos.Periodo.fecha_fin >= hoy,
        )
    )
    if cafeteria_id is not None:
        consulta = consulta.filter(modelos.Beca.cafeteria_id == cafeteria_id)
    return consulta.first()


def exigir_beca_vigente(
    db: Session, estudiante_id: int, cafeteria_id: int | None, codigo_lector: str | None = None
) -> modelos.Beca:
    beca = beca_vigente(db, estudiante_id, cafeteria_id)
    if beca is None:
        detalle = {
            "mensaje": "Sin beca vigente para el periodo/cafetería",
            "estudiante_id": estudiante_id,
            "cafeteria_id": cafeteria_id,
        }
        if codigo_lector is not None:
            detalle["codigo_lector"] = codigo_lector
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detalle)
    return beca


def hora_actual() -> time:
    return datetime.now(ZoneInfo(settings.tz)).time()


def horario_servicio(
    db: Session, cafeteria_id: int, tipo_servicio_id: int
) -> tuple[time, time] | None:
    horario = db.get(modelos.HorarioCafeteria, (cafeteria_id, tipo_servicio_id))
    if horario is not None:
        return horario.hora_inicio, horario.hora_fin
    tipo = db.get(modelos.TipoServicio, tipo_servicio_id)
    if tipo is None:
        return None
    return tipo.hora_inicio, tipo.hora_fin


def exigir_horario(
    db: Session,
    cafeteria_id: int,
    tipo_servicio_id: int,
    ahora: time | None = None,
) -> None:
    horario = horario_servicio(db, cafeteria_id, tipo_servicio_id)
    if horario is None:
        return
    inicio, fin = horario
    actual = ahora or hora_actual()
    if not inicio <= actual <= fin:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "mensaje": "Fuera del horario de servicio de la cafetería",
                "hora_inicio": inicio.strftime("%H:%M"),
                "hora_fin": fin.strftime("%H:%M"),
            },
        )


def consentimiento_v1(db: Session, estudiante_id: int) -> modelos.Consentimiento:
    consentimiento = (
        db.query(modelos.Consentimiento)
        .filter(
            modelos.Consentimiento.estudiante_id == estudiante_id,
            modelos.Consentimiento.version_politica == "v1",
            modelos.Consentimiento.aceptado.is_(True),
        )
        .first()
    )
    if consentimiento is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Consentimiento v1 requerido",
        )
    return consentimiento


def registrar_intento(
    db: Session,
    estudiante_id: int,
    cafeteria_id: int,
    resultado: modelos.ResultadoVerificacion,
    similitud: float | None = None,
    motivo: str | None = None,
) -> modelos.IntentoVerificacion:
    intento = modelos.IntentoVerificacion(
        estudiante_id=estudiante_id,
        cafeteria_id=cafeteria_id,
        resultado=resultado,
        similitud=similitud,
        motivo=motivo,
    )
    db.add(intento)
    db.flush()
    return intento


def auditar(
    db: Session,
    usuario_id: int,
    accion: str,
    entidad: str,
    entidad_id: int | None,
    detalle: dict,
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
