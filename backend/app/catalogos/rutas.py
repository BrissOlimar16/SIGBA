from datetime import time

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import modelos
from app.catalogos import servicio
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import (
    ActivacionPeriodoOut,
    CafeteriaOut,
    CierrePeriodoRequest,
    CupoUpdate,
    DiaInhabilCreate,
    DiaInhabilOut,
    HorarioCafeteriaOut,
    HorarioUpdate,
    MensajeOut,
    ParcialCreate,
    ParcialOut,
    ParcialUpdate,
    PeriodoCafeteriaOut,
    PeriodoCreate,
    PeriodoOut,
    PeriodoUpdate,
    ResumenCierrePeriodoOut,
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


def _audit_evento(
    db: Session,
    usuario_id: int,
    accion: str,
    entidad: str,
    entidad_id: int,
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


@router.get("/cafeterias", response_model=list[CafeteriaOut])
def listar_cafeterias(
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.Cafeteria]:
    return db.query(modelos.Cafeteria).order_by(modelos.Cafeteria.nombre).all()


@router.get("/cafeterias/{cafeteria_id}/horarios", response_model=list[HorarioCafeteriaOut])
def listar_horarios_cafeteria(
    cafeteria_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.HorarioCafeteria]:
    cafeteria = db.get(modelos.Cafeteria, cafeteria_id)
    if cafeteria is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cafetería no encontrada")
    return (
        db.query(modelos.HorarioCafeteria)
        .filter(modelos.HorarioCafeteria.cafeteria_id == cafeteria_id)
        .order_by(modelos.HorarioCafeteria.tipo_servicio_id)
        .all()
    )


@router.patch(
    "/cafeterias/{cafeteria_id}/horarios/{tipo_servicio_id}",
    response_model=HorarioCafeteriaOut,
)
def actualizar_horario_cafeteria(
    cafeteria_id: int,
    tipo_servicio_id: int,
    datos: HorarioUpdate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.HorarioCafeteria:
    horario = db.get(modelos.HorarioCafeteria, (cafeteria_id, tipo_servicio_id))
    if horario is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Horario de cafetería no configurado",
        )
    try:
        inicio = time.fromisoformat(datos.hora_inicio)
        fin = time.fromisoformat(datos.hora_fin)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Horario inválido",
        )
    if inicio >= fin:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="La hora de inicio debe ser anterior a la hora fin",
        )

    horario.hora_inicio = inicio
    horario.hora_fin = fin
    _audit_evento(
        db,
        usuario.id,
        "actualizar_horario",
        "horarios_cafeteria",
        cafeteria_id,
        {
            "cafeteria_id": cafeteria_id,
            "tipo_servicio_id": tipo_servicio_id,
            "hora_inicio": datos.hora_inicio,
            "hora_fin": datos.hora_fin,
        },
    )
    db.commit()
    return horario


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


@router.post("/periodos", response_model=PeriodoOut, status_code=status.HTTP_201_CREATED)
def crear_periodo(
    datos: PeriodoCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Periodo:
    periodo = servicio.crear_periodo(db, usuario.id, **datos.model_dump())
    db.commit()
    return periodo


@router.patch("/periodos/{periodo_id}", response_model=PeriodoOut)
def actualizar_periodo(
    periodo_id: int,
    datos: PeriodoUpdate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Periodo:
    periodo = servicio.actualizar_periodo(db, usuario.id, periodo_id, datos.model_dump(exclude_unset=True))
    db.commit()
    return periodo


@router.post("/periodos/{periodo_id}/activar", response_model=ActivacionPeriodoOut)
def activar_periodo(
    periodo_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin)),
) -> ActivacionPeriodoOut:
    periodo, cierre = servicio.activar_periodo(db, usuario.id, periodo_id)
    db.commit()
    return ActivacionPeriodoOut(
        periodo=periodo,
        cierre_anterior=ResumenCierrePeriodoOut(**cierre.__dict__) if cierre else None,
    )


@router.post("/periodos/{periodo_id}/cerrar", response_model=ResumenCierrePeriodoOut)
def cerrar_periodo(
    periodo_id: int,
    datos: CierrePeriodoRequest | None = None,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin)),
) -> ResumenCierrePeriodoOut:
    resumen = servicio.cerrar_periodo(
        db,
        usuario.id,
        periodo_id,
        motivo=datos.motivo if datos else None,
    )
    db.commit()
    return ResumenCierrePeriodoOut(**resumen.__dict__)


@router.get("/periodos/{periodo_id}/parciales", response_model=list[ParcialOut])
def listar_parciales(
    periodo_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.Parcial]:
    periodo = db.get(modelos.Periodo, periodo_id)
    if periodo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Periodo no encontrado")
    return (
        db.query(modelos.Parcial)
        .filter(modelos.Parcial.periodo_id == periodo_id)
        .order_by(modelos.Parcial.numero)
        .all()
    )


@router.post(
    "/periodos/{periodo_id}/parciales",
    response_model=ParcialOut,
    status_code=status.HTTP_201_CREATED,
)
def crear_parcial(
    periodo_id: int,
    datos: ParcialCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Parcial:
    parcial = servicio.crear_parcial(db, usuario.id, periodo_id, **datos.model_dump())
    db.commit()
    return parcial


@router.patch("/periodos/{periodo_id}/parciales/{parcial_id}", response_model=ParcialOut)
def actualizar_parcial(
    periodo_id: int,
    parcial_id: int,
    datos: ParcialUpdate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Parcial:
    parcial = servicio.actualizar_parcial(
        db,
        usuario.id,
        periodo_id,
        parcial_id,
        datos.model_dump(exclude_unset=True),
    )
    db.commit()
    return parcial


@router.delete("/periodos/{periodo_id}/parciales/{parcial_id}", response_model=MensajeOut)
def eliminar_parcial(
    periodo_id: int,
    parcial_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> MensajeOut:
    servicio.eliminar_parcial(db, usuario.id, periodo_id, parcial_id)
    db.commit()
    return MensajeOut(mensaje="Parcial eliminado")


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
    periodo = db.get(modelos.Periodo, periodo_id)
    if periodo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Periodo no encontrado")
    if periodo.cerrado_en is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No se pueden cambiar cupos de un periodo cerrado",
        )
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


@router.get("/dias-inhabiles", response_model=list[DiaInhabilOut])
def listar_dias_inhabiles(
    periodo_id: int | None = None,
    db: Session = Depends(get_db),
    _: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin, Rol.cafeteria)),
) -> list[modelos.DiaInhabil]:
    consulta = db.query(modelos.DiaInhabil)
    if periodo_id is not None:
        consulta = consulta.filter(modelos.DiaInhabil.periodo_id == periodo_id)
    return consulta.order_by(modelos.DiaInhabil.fecha_inicio, modelos.DiaInhabil.id).all()


@router.post("/dias-inhabiles", response_model=DiaInhabilOut, status_code=status.HTTP_201_CREATED)
def crear_dia_inhabil(
    datos: DiaInhabilCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.DiaInhabil:
    periodo = db.get(modelos.Periodo, datos.periodo_id)
    if periodo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Periodo no encontrado")
    if periodo.cerrado_en is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No se pueden agregar días inhábiles a un periodo cerrado",
        )
    if datos.fecha_inicio < periodo.fecha_inicio or datos.fecha_fin > periodo.fecha_fin:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="El rango debe estar dentro del periodo",
        )

    dia = modelos.DiaInhabil(
        periodo_id=datos.periodo_id,
        fecha_inicio=datos.fecha_inicio,
        fecha_fin=datos.fecha_fin,
        motivo=datos.motivo,
        creado_por=usuario.id,
    )
    db.add(dia)
    db.flush()
    _audit_evento(
        db,
        usuario.id,
        "alta_dia_inhabil",
        "dias_inhabiles",
        dia.id,
        {
            "periodo_id": datos.periodo_id,
            "fecha_inicio": datos.fecha_inicio.isoformat(),
            "fecha_fin": datos.fecha_fin.isoformat(),
        },
    )
    db.commit()
    return dia


@router.delete("/dias-inhabiles/{dia_id}", response_model=MensajeOut)
def eliminar_dia_inhabil(
    dia_id: int,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> MensajeOut:
    dia = db.get(modelos.DiaInhabil, dia_id)
    if dia is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Día inhábil no encontrado")

    _audit_evento(
        db,
        usuario.id,
        "eliminar_dia_inhabil",
        "dias_inhabiles",
        dia.id,
        {"periodo_id": dia.periodo_id, "fecha_inicio": dia.fecha_inicio.isoformat()},
    )
    db.delete(dia)
    db.commit()
    return MensajeOut(mensaje="Día inhábil eliminado")
