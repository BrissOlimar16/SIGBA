from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import modelos
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import AuditoriaOut
from app.modelos import Rol

router = APIRouter(prefix="/api/auditoria", tags=["auditoria"])


@router.get("", response_model=list[AuditoriaOut])
def listar_auditoria(
    usuario_id: int | None = None,
    entidad: str | None = None,
    accion: str | None = None,
    fecha_desde: date | None = None,
    fecha_hasta: date | None = None,
    limite: int = Query(default=200, ge=1, le=1000),
    db: Session = Depends(get_db),
    _: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> list[modelos.Auditoria]:
    consulta = db.query(modelos.Auditoria)
    if usuario_id is not None:
        consulta = consulta.filter(modelos.Auditoria.usuario_id == usuario_id)
    if entidad:
        consulta = consulta.filter(modelos.Auditoria.entidad == entidad)
    if accion:
        consulta = consulta.filter(modelos.Auditoria.accion == accion)
    if fecha_desde is not None:
        consulta = consulta.filter(
            modelos.Auditoria.creado_en >= datetime.combine(fecha_desde, time.min)
        )
    if fecha_hasta is not None:
        consulta = consulta.filter(
            modelos.Auditoria.creado_en
            < datetime.combine(fecha_hasta + timedelta(days=1), time.min)
        )
    return (
        consulta.order_by(modelos.Auditoria.creado_en.desc(), modelos.Auditoria.id.desc())
        .limit(limite)
        .all()
    )
