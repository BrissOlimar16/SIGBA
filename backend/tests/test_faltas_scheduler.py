from datetime import date, time
from types import SimpleNamespace
from uuid import uuid4

from conftest import CLAVE

from app import modelos
from app.faltas.servicio import generar_faltas
from app.modelos import EstatusAlerta, EstatusBeca, NombreServicio, TipoAlerta


def _contexto(db, *, inicio=date(2026, 12, 1), fin=date(2026, 12, 31)):
    sufijo = uuid4().hex[:8]
    cafeteria = modelos.Cafeteria(nombre=f"Cafetería faltas {sufijo}")
    periodo = modelos.Periodo(
        nombre=f"Periodo faltas {sufijo}",
        fecha_inicio=inicio,
        fecha_fin=fin,
        max_faltas=6,
        umbral_alerta=5,
        activo=True,
    )
    estudiante = modelos.Estudiante(matricula=f"F{sufijo}", nombres="Falta", apellidos="Prueba")
    tipo = (
        db.query(modelos.TipoServicio)
        .filter(modelos.TipoServicio.nombre == NombreServicio.comida)
        .first()
    )
    if tipo is None:
        tipo = modelos.TipoServicio(
            nombre=NombreServicio.comida,
            hora_inicio=time(13, 0),
            hora_fin=time(15, 30),
        )
        db.add(tipo)
    db.add_all([cafeteria, periodo, estudiante])
    db.flush()
    beca = modelos.Beca(
        estudiante_id=estudiante.id,
        periodo_id=periodo.id,
        cafeteria_id=cafeteria.id,
        estatus=EstatusBeca.activa,
    )
    db.add(beca)
    db.flush()
    return SimpleNamespace(
        cafeteria=cafeteria,
        periodo=periodo,
        estudiante=estudiante,
        beca=beca,
        tipo=tipo,
    )


def _falta(db, contexto, fecha, *, justificada=False):
    falta = modelos.Falta(
        beca_id=contexto.beca.id,
        tipo_servicio_id=contexto.tipo.id,
        fecha=fecha,
        justificada=justificada,
    )
    db.add(falta)
    db.flush()
    return falta


def test_genera_falta_sin_asistencia(db):
    contexto = _contexto(db)
    objetivo = date(2026, 12, 7)

    resultado = generar_faltas(db, objetivo, contexto.tipo.id)

    assert resultado.faltas_creadas == 1
    falta = (
        db.query(modelos.Falta)
        .filter(
            modelos.Falta.beca_id == contexto.beca.id,
            modelos.Falta.fecha == objetivo,
            modelos.Falta.tipo_servicio_id == contexto.tipo.id,
        )
        .one()
    )
    assert falta.anulada is False


def test_no_genera_falta_si_hay_asistencia(db):
    contexto = _contexto(db)
    objetivo = date(2026, 12, 7)
    db.add(
        modelos.Asistencia(
            beca_id=contexto.beca.id,
            cafeteria_id=contexto.cafeteria.id,
            tipo_servicio_id=contexto.tipo.id,
            fecha=objetivo,
            metodo_identificacion=modelos.MetodoIdentificacion.credencial,
            origen=modelos.OrigenAsistencia.normal,
        )
    )
    db.flush()

    resultado = generar_faltas(db, objetivo, contexto.tipo.id)

    assert resultado.faltas_creadas == 0
    assert (
        db.query(modelos.Falta)
        .filter(modelos.Falta.beca_id == contexto.beca.id)
        .count()
        == 0
    )


def test_no_genera_falta_en_fin_de_semana_ni_dia_inhabil(db):
    contexto = _contexto(db)
    sabado = date(2026, 12, 5)
    lunes = date(2026, 12, 7)
    db.add(
        modelos.DiaInhabil(
            periodo_id=contexto.periodo.id,
            fecha_inicio=lunes,
            fecha_fin=lunes,
            motivo="Suspensión",
        )
    )
    db.flush()

    assert generar_faltas(db, sabado, contexto.tipo.id).faltas_creadas == 0
    assert generar_faltas(db, lunes, contexto.tipo.id).faltas_creadas == 0


def test_quinta_falta_crea_riesgo_y_sexta_pendiente_baja(db):
    contexto = _contexto(db)
    for dia in range(1, 5):
        _falta(db, contexto, date(2026, 12, dia))
    quinta = date(2026, 12, 7)

    resultado = generar_faltas(db, quinta, contexto.tipo.id)
    db.flush()

    assert resultado.faltas_creadas == 1
    assert resultado.alertas_creadas == 1
    assert resultado.becas_pendientes_baja == 0
    alertas = db.query(modelos.Alerta).filter(modelos.Alerta.beca_id == contexto.beca.id).all()
    assert [alerta.tipo for alerta in alertas] == [TipoAlerta.riesgo]
    assert contexto.beca.estatus == EstatusBeca.activa

    sexta = date(2026, 12, 8)
    resultado = generar_faltas(db, sexta, contexto.tipo.id)
    db.flush()

    assert resultado.faltas_creadas == 1
    assert resultado.alertas_creadas == 1
    assert resultado.becas_pendientes_baja == 1
    alertas = db.query(modelos.Alerta).filter(modelos.Alerta.beca_id == contexto.beca.id).all()
    assert {alerta.tipo for alerta in alertas} == {TipoAlerta.riesgo, TipoAlerta.baja}
    assert contexto.beca.estatus == EstatusBeca.pendiente_baja


def test_faltas_justificadas_no_cuentan_para_riesgo(db):
    contexto = _contexto(db)
    for dia in range(1, 4):
        _falta(db, contexto, date(2026, 12, dia))
    _falta(db, contexto, date(2026, 12, 4), justificada=True)
    _falta(db, contexto, date(2026, 12, 5), justificada=True)

    resultado = generar_faltas(db, date(2026, 12, 7), contexto.tipo.id)
    db.flush()

    assert resultado.faltas_creadas == 1
    assert resultado.alertas_creadas == 0
    assert (
        db.query(modelos.Alerta)
        .filter(modelos.Alerta.beca_id == contexto.beca.id)
        .count()
        == 0
    )


def test_generacion_es_idempotente(db):
    contexto = _contexto(db)
    objetivo = date(2026, 12, 7)

    primera = generar_faltas(db, objetivo, contexto.tipo.id)
    segunda = generar_faltas(db, objetivo, contexto.tipo.id)
    db.flush()

    assert primera.faltas_creadas == 1
    assert segunda.faltas_creadas == 0
    assert (
        db.query(modelos.Falta)
        .filter(modelos.Falta.beca_id == contexto.beca.id)
        .count()
        == 1
    )
    assert segunda.alertas_creadas == 0


def test_generacion_filtra_por_cafeteria(db):
    contexto = _contexto(db)
    otra_cafeteria = modelos.Cafeteria(nombre=f"Cafetería otra {uuid4().hex[:8]}")
    otro_estudiante = modelos.Estudiante(
        matricula=f"O{uuid4().hex[:8]}", nombres="Otra", apellidos="Cafetería"
    )
    db.add_all([otra_cafeteria, otro_estudiante])
    db.flush()
    otra_beca = modelos.Beca(
        estudiante_id=otro_estudiante.id,
        periodo_id=contexto.periodo.id,
        cafeteria_id=otra_cafeteria.id,
        estatus=EstatusBeca.activa,
    )
    db.add(otra_beca)
    db.flush()

    resultado = generar_faltas(
        db, date(2026, 12, 7), contexto.tipo.id, contexto.cafeteria.id
    )
    db.flush()

    assert resultado.faltas_creadas == 1
    assert (
        db.query(modelos.Falta).filter(modelos.Falta.beca_id == contexto.beca.id).count()
        == 1
    )
    assert db.query(modelos.Falta).filter(modelos.Falta.beca_id == otra_beca.id).count() == 0



def _headers(client, username):
    respuesta = client.post(
        "/api/auth/login",
        json={"username": username, "password": CLAVE},
    )
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


def test_rutas_generar_y_anular_faltas(client, db, superadmin):
    contexto = _contexto(db)
    headers = _headers(client, superadmin.username)
    objetivo = date(2026, 12, 7)

    generada = client.post(
        "/api/faltas/generar",
        params={"tipo_servicio_id": contexto.tipo.id, "fecha": objetivo.isoformat()},
        headers=headers,
    )
    assert generada.status_code == 200, generada.text
    assert generada.json()["faltas_creadas"] == 1

    falta = (
        db.query(modelos.Falta)
        .filter(
            modelos.Falta.beca_id == contexto.beca.id,
            modelos.Falta.fecha == objetivo,
        )
        .one()
    )
    anuladas = client.post(
        "/api/faltas/anular-dia",
        params={
            "fecha": objetivo.isoformat(),
            "motivo": "Día inhábil",
            "tipo_servicio_id": contexto.tipo.id,
        },
        headers=headers,
    )
    assert anuladas.status_code == 200, anuladas.text
    assert falta.anulada is True
    assert falta.motivo_anulacion == "Día inhábil"
    assert any(a.accion == "anular_falta" for a in db.query(modelos.Auditoria).all())


def test_ruta_alertas_lista_y_atiende(client, db, superadmin):
    contexto = _contexto(db)
    for dia in range(1, 5):
        _falta(db, contexto, date(2026, 12, dia))
    generar_faltas(db, date(2026, 12, 7), contexto.tipo.id)
    db.flush()
    alerta = (
        db.query(modelos.Alerta)
        .filter(modelos.Alerta.beca_id == contexto.beca.id)
        .one()
    )
    headers = _headers(client, superadmin.username)

    listado = client.get("/api/alertas", params={"estatus": "pendiente"}, headers=headers)
    assert listado.status_code == 200, listado.text
    assert any(item["id"] == alerta.id for item in listado.json())

    atendida = client.post(f"/api/alertas/{alerta.id}/atender", headers=headers)
    assert atendida.status_code == 200, atendida.text
    assert atendida.json()["estatus"] == EstatusAlerta.atendida.value
    assert atendida.json()["atendida_por"] == superadmin.id
