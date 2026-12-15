from dataclasses import dataclass
from datetime import UTC, date, datetime

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import modelos
from app.modelos import EstatusAlerta, EstatusBeca, EstatusLista


@dataclass
class ResumenCierre:
    periodo_id: int
    periodo_nombre: str
    becas_finalizadas: int
    alertas_atendidas: int
    lista_espera_descartada: int


def _audit(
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


def _periodo(db: Session, periodo_id: int, *, bloquear: bool = False) -> modelos.Periodo:
    consulta = db.query(modelos.Periodo).filter(modelos.Periodo.id == periodo_id)
    if bloquear:
        consulta = consulta.with_for_update()
    periodo = consulta.first()
    if periodo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Periodo no encontrado")
    return periodo


def _validar_reglas(nombre: str, inicio: date, fin: date, max_faltas: int, umbral_alerta: int) -> None:
    if not nombre.strip():
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Nombre requerido")
    if inicio > fin:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="La fecha de inicio no puede ser posterior a la fecha fin",
        )
    if umbral_alerta > max_faltas:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="El umbral de alerta no puede superar el máximo de faltas",
        )


def _cupos_origen(db: Session, periodo_id: int | None) -> dict[int, int]:
    if periodo_id is None:
        return {}
    filas = (
        db.query(modelos.PeriodoCafeteria)
        .filter(modelos.PeriodoCafeteria.periodo_id == periodo_id)
        .all()
    )
    return {fila.cafeteria_id: fila.cupo for fila in filas}


def _periodo_origen_cupos(db: Session) -> modelos.Periodo | None:
    return (
        db.query(modelos.Periodo)
        .order_by(modelos.Periodo.activo.desc(), modelos.Periodo.fecha_inicio.desc(), modelos.Periodo.id.desc())
        .first()
    )


def _asegurar_parciales_en_rango(periodo: modelos.Periodo) -> None:
    conflicto = (
        periodo.parciales  # type: ignore[attr-defined]
        if False
        else None
    )
    _ = conflicto


def crear_periodo(
    db: Session,
    usuario_id: int,
    *,
    nombre: str,
    fecha_inicio: date,
    fecha_fin: date,
    max_faltas: int,
    umbral_alerta: int,
) -> modelos.Periodo:
    _validar_reglas(nombre, fecha_inicio, fecha_fin, max_faltas, umbral_alerta)
    nombre = nombre.strip()
    existente = db.query(modelos.Periodo.id).filter(modelos.Periodo.nombre == nombre).first()
    if existente is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe un periodo con ese nombre",
        )
    periodo = modelos.Periodo(
        nombre=nombre,
        fecha_inicio=fecha_inicio,
        fecha_fin=fecha_fin,
        max_faltas=max_faltas,
        umbral_alerta=umbral_alerta,
        activo=False,
        cerrado_en=None,
    )
    db.add(periodo)
    db.flush()

    origen = _periodo_origen_cupos(db)
    cupos = _cupos_origen(db, origen.id if origen else None)
    cafeterias = (
        db.query(modelos.Cafeteria)
        .filter(modelos.Cafeteria.activa.is_(True))
        .order_by(modelos.Cafeteria.id)
        .all()
    )
    for cafeteria in cafeterias:
        db.add(
            modelos.PeriodoCafeteria(
                periodo_id=periodo.id,
                cafeteria_id=cafeteria.id,
                cupo=cupos.get(cafeteria.id, 100),
            )
        )

    _audit(
        db,
        usuario_id,
        "crear_periodo",
        "periodos",
        periodo.id,
        {
            "nombre": periodo.nombre,
            "fecha_inicio": periodo.fecha_inicio.isoformat(),
            "fecha_fin": periodo.fecha_fin.isoformat(),
            "cupos_desde_periodo_id": origen.id if origen else None,
        },
    )
    return periodo


def actualizar_periodo(db: Session, usuario_id: int, periodo_id: int, cambios: dict) -> modelos.Periodo:
    periodo = _periodo(db, periodo_id)
    if periodo.cerrado_en is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="El periodo está cerrado y no se puede editar",
        )
    if not cambios:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No hay cambios para aplicar",
        )
    for campo, valor in cambios.items():
        setattr(periodo, campo, valor)
    _validar_reglas(
        periodo.nombre,
        periodo.fecha_inicio,
        periodo.fecha_fin,
        periodo.max_faltas,
        periodo.umbral_alerta,
    )

    parciales_fuera = (
        db.query(modelos.Parcial.id)
        .filter(
            modelos.Parcial.periodo_id == periodo.id,
            (
                (modelos.Parcial.fecha_inicio < periodo.fecha_inicio)
                | (modelos.Parcial.fecha_fin > periodo.fecha_fin)
            ),
        )
        .first()
    )
    if parciales_fuera is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Hay parciales fuera del nuevo rango del periodo",
        )
    dias_fuera = (
        db.query(modelos.DiaInhabil.id)
        .filter(
            modelos.DiaInhabil.periodo_id == periodo.id,
            (
                (modelos.DiaInhabil.fecha_inicio < periodo.fecha_inicio)
                | (modelos.DiaInhabil.fecha_fin > periodo.fecha_fin)
            ),
        )
        .first()
    )
    if dias_fuera is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Hay días inhábiles fuera del nuevo rango del periodo",
        )

    try:
        db.flush()
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe un periodo con ese nombre",
        )
    _audit(
        db,
        usuario_id,
        "actualizar_periodo",
        "periodos",
        periodo.id,
        {
            campo: valor.isoformat() if hasattr(valor, "isoformat") else valor
            for campo, valor in cambios.items()
        },
    )
    return periodo


def _validar_parcial(periodo: modelos.Periodo, numero: int, inicio: date, fin: date) -> None:
    if inicio > fin:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="La fecha de inicio no puede ser posterior a la fecha fin",
        )
    if inicio < periodo.fecha_inicio or fin > periodo.fecha_fin:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="El parcial debe estar dentro del periodo",
        )


def crear_parcial(
    db: Session,
    usuario_id: int,
    periodo_id: int,
    *,
    numero: int,
    fecha_inicio: date,
    fecha_fin: date,
) -> modelos.Parcial:
    periodo = _periodo(db, periodo_id)
    if periodo.cerrado_en is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No se pueden agregar parciales a un periodo cerrado",
        )
    _validar_parcial(periodo, numero, fecha_inicio, fecha_fin)
    existente = (
        db.query(modelos.Parcial.id)
        .filter(modelos.Parcial.periodo_id == periodo.id, modelos.Parcial.numero == numero)
        .first()
    )
    if existente is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe un parcial con ese número en el periodo",
        )
    parcial = modelos.Parcial(
        periodo_id=periodo.id,
        numero=numero,
        fecha_inicio=fecha_inicio,
        fecha_fin=fecha_fin,
    )
    db.add(parcial)
    db.flush()
    _audit(
        db,
        usuario_id,
        "crear_parcial",
        "parciales",
        parcial.id,
        {
            "periodo_id": periodo.id,
            "numero": numero,
            "fecha_inicio": fecha_inicio.isoformat(),
            "fecha_fin": fecha_fin.isoformat(),
        },
    )
    return parcial


def actualizar_parcial(
    db: Session,
    usuario_id: int,
    periodo_id: int,
    parcial_id: int,
    cambios: dict,
) -> modelos.Parcial:
    periodo = _periodo(db, periodo_id)
    if periodo.cerrado_en is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No se pueden editar parciales de un periodo cerrado",
        )
    parcial = db.get(modelos.Parcial, parcial_id)
    if parcial is None or parcial.periodo_id != periodo.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parcial no encontrado")
    if not cambios:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No hay cambios para aplicar",
        )
    for campo, valor in cambios.items():
        setattr(parcial, campo, valor)
    _validar_parcial(periodo, parcial.numero, parcial.fecha_inicio, parcial.fecha_fin)
    try:
        with db.begin_nested():
            db.flush()
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe un parcial con ese número en el periodo",
        )
    _audit(
        db,
        usuario_id,
        "actualizar_parcial",
        "parciales",
        parcial.id,
        {
            campo: valor.isoformat() if hasattr(valor, "isoformat") else valor
            for campo, valor in cambios.items()
        },
    )
    return parcial


def eliminar_parcial(db: Session, usuario_id: int, periodo_id: int, parcial_id: int) -> None:
    periodo = _periodo(db, periodo_id)
    if periodo.cerrado_en is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No se pueden eliminar parciales de un periodo cerrado",
        )
    parcial = db.get(modelos.Parcial, parcial_id)
    if parcial is None or parcial.periodo_id != periodo.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parcial no encontrado")
    _audit(
        db,
        usuario_id,
        "eliminar_parcial",
        "parciales",
        parcial.id,
        {"periodo_id": periodo.id, "numero": parcial.numero},
    )
    db.delete(parcial)
    db.flush()


def cerrar_periodo(
    db: Session,
    usuario_id: int,
    periodo_id: int,
    *,
    motivo: str | None = None,
    motivo_beca: str = "Cierre de periodo",
) -> ResumenCierre:
    periodo = _periodo(db, periodo_id, bloquear=True)
    if periodo.cerrado_en is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="El periodo ya está cerrado")
    if not periodo.activo:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Solo se puede cerrar el periodo activo")

    ahora = datetime.now(UTC)
    becas = (
        db.query(modelos.Beca)
        .filter(
            modelos.Beca.periodo_id == periodo.id,
            modelos.Beca.estatus.in_([EstatusBeca.activa, EstatusBeca.pendiente_baja]),
        )
        .with_for_update()
        .all()
    )
    beca_ids = [beca.id for beca in becas]
    for beca in becas:
        beca.estatus = EstatusBeca.finalizada
        beca.fecha_finalizacion = ahora
        beca.motivo = motivo_beca

    alertas_atendidas = 0
    if beca_ids:
        alertas_atendidas = (
            db.query(modelos.Alerta)
            .filter(
                modelos.Alerta.beca_id.in_(beca_ids),
                modelos.Alerta.estatus == EstatusAlerta.pendiente,
            )
            .update(
                {
                    modelos.Alerta.estatus: EstatusAlerta.atendida,
                    modelos.Alerta.atendida_por: usuario_id,
                    modelos.Alerta.atendida_en: ahora,
                },
                synchronize_session=False,
            )
        )

    lista_espera_descartada = (
        db.query(modelos.ListaEspera)
        .filter(
            modelos.ListaEspera.periodo_id == periodo.id,
            modelos.ListaEspera.estatus == EstatusLista.esperando,
        )
        .update({modelos.ListaEspera.estatus: EstatusLista.descartado}, synchronize_session=False)
    )

    periodo.activo = False
    periodo.cerrado_en = ahora
    resumen = ResumenCierre(
        periodo_id=periodo.id,
        periodo_nombre=periodo.nombre,
        becas_finalizadas=len(becas),
        alertas_atendidas=int(alertas_atendidas or 0),
        lista_espera_descartada=int(lista_espera_descartada or 0),
    )
    _audit(
        db,
        usuario_id,
        "cerrar_periodo",
        "periodos",
        periodo.id,
        {
            "motivo": motivo,
            "becas_finalizadas": resumen.becas_finalizadas,
            "alertas_atendidas": resumen.alertas_atendidas,
            "lista_espera_descartada": resumen.lista_espera_descartada,
        },
    )
    return resumen


def activar_periodo(
    db: Session, usuario_id: int, periodo_id: int, *, hoy: date | None = None
) -> tuple[modelos.Periodo, ResumenCierre | None]:
    actual = date.today() if hoy is None else hoy
    periodo = _periodo(db, periodo_id, bloquear=True)
    if periodo.cerrado_en is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="No se puede activar un periodo cerrado")
    if periodo.activo:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="El periodo ya está activo")
    if actual < periodo.fecha_inicio or actual > periodo.fecha_fin:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Solo se puede activar un periodo cuya fecha actual esté dentro de su rango",
        )
    cupos = (
        db.query(func.count(modelos.PeriodoCafeteria.cafeteria_id))
        .filter(modelos.PeriodoCafeteria.periodo_id == periodo.id)
        .scalar()
    )
    if int(cupos or 0) == 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="El periodo no tiene cupos configurados",
        )

    activos = (
        db.query(modelos.Periodo)
        .filter(modelos.Periodo.activo.is_(True), modelos.Periodo.id != periodo.id)
        .with_for_update()
        .all()
    )
    cierre = None
    for anterior in activos:
        cierre = cerrar_periodo(
            db,
            usuario_id,
            anterior.id,
            motivo=f"Activación del periodo {periodo.nombre}",
            motivo_beca=f"Cierre por activación de {periodo.nombre}",
        )

    periodo.activo = True
    periodo.cerrado_en = None
    _audit(db, usuario_id, "activar_periodo", "periodos", periodo.id, {"periodo_anterior_id": cierre.periodo_id if cierre else None})
    return periodo, cierre
