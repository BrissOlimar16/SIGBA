from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import modelos
from app.becas import servicio
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import (
    BecaCancelarCreate,
    BecaCreate,
    BecaOut,
    ListaEsperaCreate,
    ListaEsperaOut,
    ListaEsperaUpdate,
    PromoverListaEsperaCreate,
)
from app.modelos import EstatusBeca, EstatusLista, Rol

router = APIRouter(prefix="/api", tags=["becas"])

def _audit(db: Session, usuario_id: int, accion: str, entidad: str, entidad_id: int, detalle: dict) -> None:
    db.add(
        modelos.Auditoria(
            usuario_id=usuario_id,
            accion=accion,
            entidad=entidad,
            entidad_id=entidad_id,
            detalle=detalle,
        )
    )


@router.post("/becas", response_model=BecaOut, status_code=status.HTTP_201_CREATED)
def crear_beca(
    datos: BecaCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Beca:
    try:
        beca = servicio.crear_beca(db, usuario.id, datos)
    except servicio.CupoLleno as exc:
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"mensaje": "Cupo lleno", "lista_espera_id": exc.lista_espera_id},
        ) from exc
    db.commit()
    return beca


@router.post("/becas/{beca_id}/cancelar", response_model=BecaOut)
def cancelar_beca(
    beca_id: int,
    datos: BecaCancelarCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Beca:
    try:
        beca = servicio.cancelar_beca(db, usuario.id, beca_id, datos.motivo)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return db.get(modelos.Beca, beca.id)


@router.post("/lista-espera/{entrada_id}/promover", response_model=BecaOut, status_code=status.HTTP_201_CREATED)
def promover_lista_espera(
    entrada_id: int,
    datos: PromoverListaEsperaCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Beca:
    try:
        beca, _ = servicio.promover_lista_espera(db, usuario.id, entrada_id, datos.cafeteria_id)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return db.get(modelos.Beca, beca.id)


@router.get("/becas", response_model=list[BecaOut])
def listar_becas(
    estudiante_id: int | None = None,
    periodo_id: int | None = None,
    cafeteria_id: int | None = None,
    estatus: EstatusBeca | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.Beca]:
    consulta = db.query(modelos.Beca)
    if usuario.rol == Rol.cafeteria:
        consulta = consulta.filter(modelos.Beca.cafeteria_id == usuario.cafeteria_id)
    if estudiante_id is not None:
        consulta = consulta.filter(modelos.Beca.estudiante_id == estudiante_id)
    if periodo_id is not None:
        consulta = consulta.filter(modelos.Beca.periodo_id == periodo_id)
    if cafeteria_id is not None:
        consulta = consulta.filter(modelos.Beca.cafeteria_id == cafeteria_id)
    if estatus is not None:
        consulta = consulta.filter(modelos.Beca.estatus == estatus)
    return consulta.order_by(modelos.Beca.id).all()


@router.post("/lista-espera", response_model=ListaEsperaOut, status_code=status.HTTP_201_CREATED)
def crear_lista_espera(
    datos: ListaEsperaCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.ListaEspera:
    periodo = db.get(modelos.Periodo, datos.periodo_id)
    if periodo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Periodo no encontrado")

    entrada = modelos.ListaEspera(**datos.model_dump())
    db.add(entrada)
    db.flush()
    _audit(db, usuario.id, "lista_espera", "lista_espera", entrada.id, {"periodo_id": datos.periodo_id})
    db.commit()
    return entrada


@router.get("/lista-espera", response_model=list[ListaEsperaOut])
def listar_lista_espera(
    periodo_id: int | None = None,
    estatus: EstatusLista | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> list[modelos.ListaEspera]:
    consulta = db.query(modelos.ListaEspera)
    if periodo_id is not None:
        consulta = consulta.filter(modelos.ListaEspera.periodo_id == periodo_id)
    if estatus is not None:
        consulta = consulta.filter(modelos.ListaEspera.estatus == estatus)
    return consulta.order_by(modelos.ListaEspera.posicion, modelos.ListaEspera.id).all()


@router.patch("/lista-espera/{entrada_id}", response_model=ListaEsperaOut)
def actualizar_lista_espera(
    entrada_id: int,
    datos: ListaEsperaUpdate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.ListaEspera:
    entrada = db.get(modelos.ListaEspera, entrada_id)
    if entrada is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entrada no encontrada")

    cambios = datos.model_dump(exclude_unset=True)
    for campo, valor in cambios.items():
        setattr(entrada, campo, valor)
    _audit(db, usuario.id, "edicion_lista_espera", "lista_espera", entrada.id, {"campos": sorted(cambios)})
    db.commit()
    return entrada
