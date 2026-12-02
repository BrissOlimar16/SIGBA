from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import modelos
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import (
    CafeteriaOut,
    CupoUpdate,
    PeriodoCafeteriaOut,
    PeriodoOut,
    TipoServicioOut,
)
from app.modelos import Rol

router = APIRouter(prefix="/api", tags=["catalogos"])


def _audit(db: Session, usuario_id: int, periodo_id: int, detalle: dict) -> None:
    db.add(
        modelos.Auditoria(
            usuario_id=usuario_id,
            accion="cupo",
            entidad="periodo_cafeteria",
            entidad_id=periodo_id,
            detalle=detalle,
        )
    )


@router.get("/cafeterias", response_model=list[CafeteriaOut])
def listar_cafeterias(
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.Cafeteria]:
    return db.query(modelos.Cafeteria).order_by(modelos.Cafeteria.nombre).all()


@router.get("/tipos-servicio", response_model=list[TipoServicioOut])
def listar_tipos_servicio(
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.TipoServicio]:
    return db.query(modelos.TipoServicio).order_by(modelos.TipoServicio.hora_inicio).all()


@router.get("/periodos", response_model=list[PeriodoOut])
def listar_periodos(
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.Periodo]:
    return db.query(modelos.Periodo).order_by(modelos.Periodo.fecha_inicio.desc()).all()


@router.get("/periodos/{periodo_id}/cafeterias", response_model=list[PeriodoCafeteriaOut])
def listar_cafeterias_periodo(
    periodo_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.PeriodoCafeteria]:
    periodo = db.get(modelos.Periodo, periodo_id)
    if periodo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Periodo no encontrado")

    return (
        db.query(modelos.PeriodoCafeteria)
        .filter(modelos.PeriodoCafeteria.periodo_id == periodo_id)
        .order_by(modelos.PeriodoCafeteria.cafeteria_id)
        .all()
    )


@router.patch(
    "/periodos/{periodo_id}/cafeterias/{cafeteria_id}/cupo",
    response_model=PeriodoCafeteriaOut,
)
def actualizar_cupo(
    periodo_id: int,
    cafeteria_id: int,
    datos: CupoUpdate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.PeriodoCafeteria:
    relacion = db.get(modelos.PeriodoCafeteria, (periodo_id, cafeteria_id))
    if relacion is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Periodo/cafetería no configurado",
        )

    relacion.cupo = datos.cupo
    _audit(db, usuario.id, periodo_id, {"cafeteria_id": cafeteria_id, "cupo": datos.cupo})
    db.commit()
    return relacion
