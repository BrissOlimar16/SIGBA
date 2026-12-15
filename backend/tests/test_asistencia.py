from datetime import date, time, timedelta
from types import SimpleNamespace
from uuid import uuid4

import numpy as np
import pytest
from conftest import CLAVE

from app import modelos
from app.asistencia import servicio as asistencia_servicio
from app.facial import motor
from app.facial.motor import Verificacion
from app.modelos import ResultadoVerificacion

EMBEDDING = np.linspace(0.0, 1.0, 128, dtype=np.float32).tobytes()


def _headers(client, username):
    respuesta = client.post("/api/auth/login", json={"username": username, "password": CLAVE})
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


@pytest.fixture()
def contexto(db):
    sufijo = uuid4().hex[:8]
    cafeteria = modelos.Cafeteria(nombre=f"Cafetería asistencia {sufijo}")
    periodo = modelos.Periodo(
        nombre=f"Periodo {sufijo}",
        fecha_inicio=date.today() - timedelta(days=1),
        fecha_fin=date.today() + timedelta(days=1),
        activo=True,
    )
    codigo = f"{uuid4().int % 10**10:010d}"
    estudiante = modelos.Estudiante(
        matricula=f"M{sufijo}",
        nombres="Asistencia",
        apellidos="Prueba",
        codigo_lector=codigo,
    )
    tipo_servicio = (
        db.query(modelos.TipoServicio)
        .filter(modelos.TipoServicio.nombre == modelos.NombreServicio.comida)
        .first()
    )
    if tipo_servicio is None:
        tipo_servicio = modelos.TipoServicio(
            nombre=modelos.NombreServicio.comida,
            hora_inicio=time(13, 0),
            hora_fin=time(15, 30),
        )
        db.add(tipo_servicio)
    db.add_all([cafeteria, periodo, estudiante])
    db.flush()
    credencial = modelos.Credencial(
        estudiante_id=estudiante.id,
        codigo_lector=codigo,
        tipo=modelos.TipoCredencial.credencial,
    )
    beca = modelos.Beca(
        estudiante_id=estudiante.id,
        periodo_id=periodo.id,
        cafeteria_id=cafeteria.id,
        estatus=modelos.EstatusBeca.activa,
    )
    db.add_all([credencial, beca])
    horario = modelos.HorarioCafeteria(
        cafeteria_id=cafeteria.id,
        tipo_servicio_id=tipo_servicio.id,
        hora_inicio=time(0, 0),
        hora_fin=time(23, 59),
    )
    db.add(horario)
    db.flush()
    return SimpleNamespace(
        cafeteria=cafeteria,
        periodo=periodo,
        estudiante=estudiante,
        credencial=credencial,
        beca=beca,
        tipo_servicio=tipo_servicio,
        codigo=codigo,
    )


def _datos(contexto, metodo):
    datos = {
        "estudiante_id": str(contexto.estudiante.id),
        "tipo_servicio_id": str(contexto.tipo_servicio.id),
        "metodo": metodo,
        "cafeteria_id": str(contexto.cafeteria.id),
    }
    if metodo == "credencial":
        datos["codigo_lector"] = contexto.codigo
    else:
        datos["matricula_manual"] = contexto.estudiante.matricula
    return datos


def test_registrar_por_credencial(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)

    respuesta = client.post("/api/asistencia/registrar", headers=headers, data=_datos(contexto, "credencial"))
    assert respuesta.status_code == 201, respuesta.text
    data = respuesta.json()
    assert data["beca_id"] == contexto.beca.id
    assert data["origen"] == "normal"
    assert data["metodo_identificacion"] == "credencial"
    assert data["registrado_por"] == superadmin.id
    assert data["similitud"] is None
    assert data["liveness_score"] is None

    registro = (
        db.query(modelos.Asistencia)
        .filter(modelos.Asistencia.beca_id == contexto.beca.id)
        .one()
    )
    assert registro.fecha == date.today()
    auditoria = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.accion == "registro_asistencia",
            modelos.Auditoria.entidad_id == registro.id,
        )
        .one()
    )
    assert auditoria.detalle["metodo"] == "credencial"


def test_registrar_por_rostro(client, db, superadmin, contexto, monkeypatch):
    db.add(
        modelos.Rostro(
            estudiante_id=contexto.estudiante.id,
            embedding=EMBEDDING,
            version_modelo=motor.VERSION_MODELO,
            calidad=0.9,
        )
    )
    db.add(
        modelos.Consentimiento(
            estudiante_id=contexto.estudiante.id,
            aceptado=True,
            version_politica="v1",
        )
    )
    db.flush()
    monkeypatch.setattr(
        motor,
        "verificar",
        lambda contenido, embeddings: Verificacion(ResultadoVerificacion.exitoso, 0.88, 0.35, None),
    )
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        "/api/asistencia/registrar",
        headers=headers,
        data=_datos(contexto, "rostro"),
        files={"imagen": ("f.jpg", b"contenido", "image/jpeg")},
    )
    assert respuesta.status_code == 201, respuesta.text
    data = respuesta.json()
    assert data["metodo_identificacion"] == "rostro"
    assert data["similitud"] == 0.88
    assert data["liveness_score"] == 0.35

    intento = (
        db.query(modelos.IntentoVerificacion)
        .filter(modelos.IntentoVerificacion.estudiante_id == contexto.estudiante.id)
        .one()
    )
    assert intento.cafeteria_id == contexto.cafeteria.id
    assert intento.resultado == ResultadoVerificacion.exitoso


def test_registrar_por_rostro_sin_consentimiento(client, db, superadmin, contexto, monkeypatch):
    monkeypatch.setattr(
        motor,
        "verificar",
        lambda contenido, embeddings: Verificacion(ResultadoVerificacion.exitoso, 0.88, 0.35, None),
    )
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        "/api/asistencia/registrar",
        headers=headers,
        data=_datos(contexto, "rostro"),
        files={"imagen": ("f.jpg", b"contenido", "image/jpeg")},
    )
    assert respuesta.status_code == 403
    assert (
        db.query(modelos.Asistencia)
        .filter(modelos.Asistencia.beca_id == contexto.beca.id)
        .count()
        == 0
    )


def test_contingencia_sin_biometria(client, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    datos = _datos(contexto, "matricula_manual")
    datos["motivo"] = "Falla del lector"

    respuesta = client.post("/api/asistencia/contingencia", headers=headers, data=datos)
    assert respuesta.status_code == 201, respuesta.text
    data = respuesta.json()
    assert data["origen"] == "contingencia"
    assert data["motivo"] == "Falla del lector"
    assert data["similitud"] is None
    assert data["liveness_score"] is None

    rostro = client.post(
        "/api/asistencia/contingencia",
        headers=headers,
        data={**datos, "metodo": "rostro"},
    )
    assert rostro.status_code == 422


def test_asistencia_duplicada_devuelve_409(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    datos = _datos(contexto, "credencial")

    primera = client.post("/api/asistencia/registrar", headers=headers, data=datos)
    assert primera.status_code == 201, primera.text
    segunda = client.post("/api/asistencia/registrar", headers=headers, data=datos)
    assert segunda.status_code == 409
    assert (
        db.query(modelos.Asistencia)
        .filter(modelos.Asistencia.beca_id == contexto.beca.id)
        .count()
        == 1
    )


def test_rechaza_asistencia_fuera_del_horario(
    client, db, superadmin, contexto, monkeypatch
):
    horario = db.get(
        modelos.HorarioCafeteria,
        (contexto.cafeteria.id, contexto.tipo_servicio.id),
    )
    horario.hora_inicio = time(13, 0)
    horario.hora_fin = time(15, 30)
    db.flush()
    monkeypatch.setattr(asistencia_servicio, "hora_actual", lambda: time(20, 0))
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        "/api/asistencia/registrar",
        headers=headers,
        data=_datos(contexto, "credencial"),
    )

    assert respuesta.status_code == 409, respuesta.text
    assert respuesta.json()["detail"]["mensaje"] == "Fuera del horario de servicio de la cafetería"
    assert (
        db.query(modelos.Asistencia)
        .filter(modelos.Asistencia.beca_id == contexto.beca.id)
        .count()
        == 0
    )


def test_listar_asistencia_con_filtros(client, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    registro = client.post(
        "/api/asistencia/registrar",
        headers=headers,
        data=_datos(contexto, "matricula_manual"),
    )
    assert registro.status_code == 201, registro.text

    respuesta = client.get(
        "/api/asistencia",
        headers=headers,
        params={
            "fecha": date.today().isoformat(),
            "beca_id": contexto.beca.id,
            "cafeteria_id": contexto.cafeteria.id,
        },
    )
    assert respuesta.status_code == 200, respuesta.text
    assert [item["id"] for item in respuesta.json()] == [registro.json()["id"]]

    sin_coincidencias = client.get(
        "/api/asistencia",
        headers=headers,
        params={"beca_id": contexto.beca.id + 99999},
    )
    assert sin_coincidencias.json() == []


def test_rostro_fallido_conserva_intento_sin_asistencia(client, db, superadmin, contexto, monkeypatch):
    db.add(
        modelos.Rostro(
            estudiante_id=contexto.estudiante.id,
            embedding=EMBEDDING,
            version_modelo=motor.VERSION_MODELO,
            calidad=0.9,
        )
    )
    db.add(
        modelos.Consentimiento(
            estudiante_id=contexto.estudiante.id,
            aceptado=True,
            version_politica="v1",
        )
    )
    db.flush()
    monkeypatch.setattr(
        motor,
        "verificar",
        lambda contenido, embeddings: Verificacion(
            ResultadoVerificacion.fallido, 0.2, 0.1, "no coincide"
        ),
    )
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        "/api/asistencia/registrar",
        headers=headers,
        data=_datos(contexto, "rostro"),
        files={"imagen": ("f.jpg", b"contenido", "image/jpeg")},
    )

    assert respuesta.status_code == 422, respuesta.text
    intento = (
        db.query(modelos.IntentoVerificacion)
        .filter(modelos.IntentoVerificacion.estudiante_id == contexto.estudiante.id)
        .one()
    )
    assert intento.resultado == ResultadoVerificacion.fallido
    assert (
        db.query(modelos.Asistencia)
        .filter(modelos.Asistencia.beca_id == contexto.beca.id)
        .count()
        == 0
    )


def test_rostro_exitoso_con_duplicado_conserva_intento(client, db, superadmin, contexto, monkeypatch):
    db.add(
        modelos.Rostro(
            estudiante_id=contexto.estudiante.id,
            embedding=EMBEDDING,
            version_modelo=motor.VERSION_MODELO,
            calidad=0.9,
        )
    )
    db.add(
        modelos.Consentimiento(
            estudiante_id=contexto.estudiante.id,
            aceptado=True,
            version_politica="v1",
        )
    )
    db.flush()
    monkeypatch.setattr(
        motor,
        "verificar",
        lambda contenido, embeddings: Verificacion(ResultadoVerificacion.exitoso, 0.9, 0.4, None),
    )
    headers = _headers(client, superadmin.username)
    primera = client.post(
        "/api/asistencia/registrar",
        headers=headers,
        data=_datos(contexto, "credencial"),
    )
    assert primera.status_code == 201, primera.text

    respuesta = client.post(
        "/api/asistencia/registrar",
        headers=headers,
        data=_datos(contexto, "rostro"),
        files={"imagen": ("f.jpg", b"contenido", "image/jpeg")},
    )

    assert respuesta.status_code == 409, respuesta.text
    intento = (
        db.query(modelos.IntentoVerificacion)
        .filter(modelos.IntentoVerificacion.estudiante_id == contexto.estudiante.id)
        .one()
    )
    assert intento.resultado == ResultadoVerificacion.exitoso
    assert (
        db.query(modelos.Asistencia)
        .filter(modelos.Asistencia.beca_id == contexto.beca.id)
        .count()
        == 1
    )
