from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import modelos
from app.becas import servicio
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import AlertaOut, BecaCancelarCreate
from app.modelos import EstatusAlerta, EstatusBeca, Rol, TipoAlerta

router = APIRouter(prefix="/api/alertas", tags=["alertas"])


def _auditar(
    db: Session,
    usuario_id: int,
    accion: str,
    alerta_id: int,
    detalle: dict | None = None,
) -> None:
    db.add(
        modelos.Auditoria(
            usuario_id=usuario_id,
            accion=accion,
            entidad="alertas",
            entidad_id=alerta_id,
            detalle=detalle or {},
        )
    )


@router.get("", response_model=list[AlertaOut])
def listar_alertas(
    estatus: EstatusAlerta | None = None,
    tipo: TipoAlerta | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.Alerta]:
    consulta = db.query(modelos.Alerta)
    if usuario.rol == Rol.cafeteria:
        consulta = consulta.join(modelos.Beca).filter(
            modelos.Beca.cafeteria_id == usuario.cafeteria_id
        )
    if estatus is not None:
        consulta = consulta.filter(modelos.Alerta.estatus == estatus)
    if tipo is not None:
        consulta = consulta.filter(modelos.Alerta.tipo == tipo)
    return consulta.order_by(modelos.Alerta.creada_en.desc(), modelos.Alerta.id.desc()).all()


@router.post("/{alerta_id}/atender", response_model=AlertaOut)
def atender_alerta(
    alerta_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Alerta:
    alerta = db.get(modelos.Alerta, alerta_id)
    if alerta is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alerta no encontrada")
    if alerta.estatus != EstatusAlerta.pendiente:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="La alerta ya fue atendida")

    alerta.estatus = EstatusAlerta.atendida
    alerta.atendida_por = usuario.id
    alerta.atendida_en = datetime.now(UTC)
    _auditar(db, usuario.id, "atender_alerta", alerta.id)
    return alerta


@router.post("/{alerta_id}/confirmar-baja", response_model=AlertaOut)
def confirmar_baja(
    alerta_id: int,
    datos: BecaCancelarCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Alerta:
    alerta = db.get(modelos.Alerta, alerta_id)
    if alerta is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alerta no encontrada")
    if alerta.estatus != EstatusAlerta.pendiente:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="La alerta ya fue atendida")
    if alerta.tipo != TipoAlerta.baja:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Solo las alertas de baja se pueden confirmar",
        )

    beca = db.get(modelos.Beca, alerta.beca_id)
    if beca is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Beca no encontrada")
    if beca.estatus not in (EstatusBeca.activa, EstatusBeca.pendiente_baja):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="La beca ya no está activa ni pendiente de baja",
        )

    servicio.cancelar_beca(db, usuario.id, beca.id, datos.motivo)
    alerta.estatus = EstatusAlerta.atendida
    alerta.atendida_por = usuario.id
    alerta.atendida_en = datetime.now(UTC)
    _auditar(
        db,
        usuario.id,
        "confirmar_baja",
        alerta.id,
        {"beca_id": beca.id, "motivo": datos.motivo},
    )
    return alerta
