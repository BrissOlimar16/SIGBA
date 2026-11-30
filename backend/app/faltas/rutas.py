from datetime import UTC, date, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import modelos
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import FaltaOut, PermisoCreate, PermisoOut
from app.modelos import EstatusPermiso, Rol

faltas_router = APIRouter(prefix="/api/faltas", tags=["faltas"])
permisos_router = APIRouter(prefix="/api/permisos", tags=["permisos"])


def _auditar(db: Session, usuario_id: int, accion: str, entidad: str, entidad_id: int) -> None:
    db.add(
        modelos.Auditoria(
            usuario_id=usuario_id,
            accion=accion,
            entidad=entidad,
            entidad_id=entidad_id,
            detalle={},
        )
    )


@faltas_router.get("", response_model=list[FaltaOut])
def listar_faltas(
    estudiante_id: int | None = None,
    periodo_id: int | None = None,
    fecha_desde: date | None = None,
    fecha_hasta: date | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.Falta]:
    consulta = db.query(modelos.Falta).join(modelos.Beca)
    if usuario.rol == Rol.cafeteria:
        consulta = consulta.filter(modelos.Beca.cafeteria_id == usuario.cafeteria_id)
    if estudiante_id is not None:
        consulta = consulta.filter(modelos.Beca.estudiante_id == estudiante_id)
    if periodo_id is not None:
        consulta = consulta.filter(modelos.Beca.periodo_id == periodo_id)
    if fecha_desde is not None:
        consulta = consulta.filter(modelos.Falta.fecha >= fecha_desde)
    if fecha_hasta is not None:
        consulta = consulta.filter(modelos.Falta.fecha <= fecha_hasta)
    return consulta.order_by(modelos.Falta.fecha.desc()).all()


@faltas_router.post("/{falta_id}/anular", response_model=FaltaOut)
def anular_falta(
    falta_id: int,
    motivo: str,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Falta:
    falta = db.get(modelos.Falta, falta_id)
    if falta is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Falta no encontrada")
    if falta.anulada:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="La falta ya está anulada")

    falta.anulada = True
    falta.motivo_anulacion = motivo
    falta.anulada_por = usuario.id
    _auditar(db, usuario.id, "anular_falta", "faltas", falta.id)
    return falta


@permisos_router.get("", response_model=list[PermisoOut])
def listar_permisos(
    estatus: EstatusPermiso | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.Permiso]:
    consulta = db.query(modelos.Permiso).join(modelos.Beca)
    if usuario.rol == Rol.cafeteria:
        consulta = consulta.filter(modelos.Beca.cafeteria_id == usuario.cafeteria_id)
    if estatus is not None:
        consulta = consulta.filter(modelos.Permiso.estatus == estatus)
    return consulta.order_by(modelos.Permiso.creado_en.desc()).all()


@permisos_router.post("", response_model=PermisoOut, status_code=status.HTTP_201_CREATED)
def crear_permiso(
    falta_id: int,
    datos: PermisoCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Permiso:
    falta = db.get(modelos.Falta, falta_id)
    if falta is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Falta no encontrada")
    if falta.anulada:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="La falta está anulada")

    existente = (
        db.query(modelos.Permiso).filter(modelos.Permiso.falta_id == falta_id).first()
    )
    if existente is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="La falta ya tiene permiso")

    permiso = modelos.Permiso(
        beca_id=falta.beca_id,
        falta_id=falta.id,
        justificante_url=datos.justificante_url,
        motivo=datos.motivo,
        creado_por=usuario.id,
    )
    db.add(permiso)
    db.flush()
    _auditar(db, usuario.id, "crear_permiso", "permisos", permiso.id)
    return permiso


def autorizar_permiso(db: Session, permiso_id: int, usuario_id: int) -> modelos.Permiso:
    permiso = db.get(modelos.Permiso, permiso_id)
    if permiso is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Permiso no encontrado")
    if permiso.estatus != EstatusPermiso.pendiente:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="El permiso no está pendiente")

    falta = db.get(modelos.Falta, permiso.falta_id)
    if falta is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Falta no encontrada")

    ahora = datetime.now(UTC)
    permiso.estatus = EstatusPermiso.autorizado
    permiso.autorizado_por = usuario_id
    permiso.autorizado_at = ahora
    falta.justificada = True
    falta.justificada_por = usuario_id
    falta.justificada_at = ahora
    falta.permiso_id = permiso.id
    _auditar(db, usuario_id, "autorizar_permiso", "permisos", permiso.id)
    return permiso


@permisos_router.post("/{permiso_id}/autorizar", response_model=PermisoOut)
def autorizar_permiso_ruta(
    permiso_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin)),
) -> modelos.Permiso:
    return autorizar_permiso(db, permiso_id, usuario.id)
