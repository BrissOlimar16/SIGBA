from datetime import UTC, date, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import modelos
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import (
    FaltaOut,
    GeneracionFaltasOut,
    MensajeOut,
    PermisoCreate,
    PermisoOut,
)
from app.faltas.servicio import generar_faltas
from app.modelos import EstatusPermiso, Rol

faltas_router = APIRouter(prefix="/api/faltas", tags=["faltas"])
permisos_router = APIRouter(prefix="/api/permisos", tags=["permisos"])


def _auditar(
    db: Session,
    usuario_id: int,
    accion: str,
    entidad: str,
    entidad_id: int,
    detalle: dict | None = None,
) -> None:
    db.add(
        modelos.Auditoria(
            usuario_id=usuario_id,
            accion=accion,
            entidad=entidad,
            entidad_id=entidad_id,
            detalle=detalle or {},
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


@faltas_router.post("/generar", response_model=GeneracionFaltasOut)
def generar_faltas_dia(
    tipo_servicio_id: int,
    fecha: date | None = None,
    cafeteria_id: int | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> GeneracionFaltasOut:
    objetivo = fecha or date.today()
    try:
        resultado = generar_faltas(db, objetivo, tipo_servicio_id, cafeteria_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    db.commit()
    return GeneracionFaltasOut(
        fecha=resultado.fecha,
        tipo_servicio_id=resultado.tipo_servicio_id,
        faltas_creadas=resultado.faltas_creadas,
        alertas_creadas=resultado.alertas_creadas,
        becas_pendientes_baja=resultado.becas_pendientes_baja,
    )


@faltas_router.post("/anular-dia", response_model=MensajeOut)
def anular_faltas_dia(
    fecha: date,
    motivo: str,
    tipo_servicio_id: int | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> MensajeOut:
    consulta = db.query(modelos.Falta).filter(
        modelos.Falta.fecha == fecha,
        modelos.Falta.anulada.is_(False),
    )
    if tipo_servicio_id is not None:
        consulta = consulta.filter(modelos.Falta.tipo_servicio_id == tipo_servicio_id)
    faltas = consulta.all()
    for falta in faltas:
        falta.anulada = True
        falta.motivo_anulacion = motivo
        falta.anulada_por = usuario.id
        _auditar(db, usuario.id, "anular_falta", "faltas", falta.id)
    db.commit()
    return MensajeOut(mensaje=f"Se anularon {len(faltas)} faltas del {fecha.isoformat()}")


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


@permisos_router.post("/{permiso_id}/rechazar", response_model=PermisoOut)
def rechazar_permiso(
    permiso_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin)),
) -> modelos.Permiso:
    permiso = db.get(modelos.Permiso, permiso_id)
    if permiso is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Permiso no encontrado")
    if permiso.estatus != EstatusPermiso.pendiente:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="El permiso no está pendiente",
        )

    permiso.estatus = EstatusPermiso.rechazado
    _auditar(
        db,
        usuario.id,
        "rechazar_permiso",
        "permisos",
        permiso.id,
        {"falta_id": permiso.falta_id},
    )
    return permiso
