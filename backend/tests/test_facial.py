from datetime import UTC, datetime
from types import SimpleNamespace
from uuid import uuid4

import numpy as np
import pytest
from conftest import CLAVE

from app import modelos
from app.facial import motor
from app.facial.motor import CalidadBajaError, Enrolamiento, LivenessError, Verificacion
from app.modelos import ResultadoVerificacion

EMBEDDING = np.linspace(0.0, 1.0, 128, dtype=np.float32).tobytes()


def _headers(client, username):
    respuesta = client.post("/api/auth/login", json={"username": username, "password": CLAVE})
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


@pytest.fixture()
def contexto(db):
    sufijo = uuid4().hex[:8]
    cafeteria = modelos.Cafeteria(nombre=f"Cafetería facial {sufijo}")
    estudiante = modelos.Estudiante(matricula=f"M{sufijo}", nombres="Rostro", apellidos="Prueba")
    db.add_all([cafeteria, estudiante])
    db.flush()
    consentimiento = modelos.Consentimiento(
        estudiante_id=estudiante.id,
        aceptado=True,
        version_politica="v1",
        fecha_aceptacion=datetime.now(UTC),
    )
    db.add(consentimiento)
    db.flush()
    return SimpleNamespace(cafeteria=cafeteria, estudiante=estudiante, consentimiento=consentimiento)


def _imagenes(n=3):
    return [("imagenes", (f"f{i}.jpg", b"contenido", "image/jpeg")) for i in range(n)]


def test_enroll_guarda_embedding_y_audita(client, db, superadmin, contexto, monkeypatch):
    monkeypatch.setattr(
        motor,
        "enrolar",
        lambda imagenes: Enrolamiento(EMBEDDING, 0.91, 0.25),
    )
    monkeypatch.setattr(motor, "buscar_duplicado", lambda embedding, candidatos: None)
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        "/api/facial/enroll",
        headers=headers,
        data={"estudiante_id": str(contexto.estudiante.id)},
        files=_imagenes(),
    )
    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["registros"] == 1

    rostros = (
        db.query(modelos.Rostro)
        .filter(modelos.Rostro.estudiante_id == contexto.estudiante.id)
        .all()
    )
    assert len(rostros) == 1
    assert len(bytes(rostros[0].embedding)) == 512
    assert rostros[0].version_modelo == motor.VERSION_MODELO
    assert float(rostros[0].calidad) == pytest.approx(0.91)
    assert rostros[0].creado_por == superadmin.id

    auditoria = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.accion == "enroll_facial",
            modelos.Auditoria.entidad_id == contexto.estudiante.id,
        )
        .one()
    )
    assert "embedding" not in str(auditoria.detalle)
    assert auditoria.detalle["imagenes"] == 3


@pytest.mark.parametrize(
    ("error", "esperado"),
    [(LivenessError("spoof"), "spoof"), (CalidadBajaError("baja"), "baja")],
)
def test_enroll_rechaza_liveness_y_calidad(
    client, db, superadmin, contexto, monkeypatch, error, esperado
):
    def fallar(imagenes):
        raise error

    monkeypatch.setattr(motor, "enrolar", fallar)
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        "/api/facial/enroll",
        headers=headers,
        data={"estudiante_id": str(contexto.estudiante.id)},
        files=_imagenes(),
    )
    assert respuesta.status_code == 422
    assert esperado in respuesta.json()["detail"]
    assert (
        db.query(modelos.Rostro)
        .filter(modelos.Rostro.estudiante_id == contexto.estudiante.id)
        .count()
        == 0
    )


def test_enroll_rechaza_duplicado(client, db, superadmin, contexto, monkeypatch):
    monkeypatch.setattr(
        motor,
        "enrolar",
        lambda imagenes: Enrolamiento(EMBEDDING, 0.9, 0.2),
    )
    monkeypatch.setattr(motor, "buscar_duplicado", lambda embedding, candidatos: 123)
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        "/api/facial/enroll",
        headers=headers,
        data={"estudiante_id": str(contexto.estudiante.id)},
        files=_imagenes(),
    )
    assert respuesta.status_code == 409
    assert (
        db.query(modelos.Rostro)
        .filter(modelos.Rostro.estudiante_id == contexto.estudiante.id)
        .count()
        == 0
    )


def test_enroll_y_verify_exigen_consentimiento(client, db, superadmin, monkeypatch):
    sufijo = uuid4().hex[:8]
    cafeteria = modelos.Cafeteria(nombre=f"Cafetería sin consentimiento {sufijo}")
    estudiante = modelos.Estudiante(matricula=f"M{sufijo}", nombres="Sin", apellidos="Consentimiento")
    db.add_all([cafeteria, estudiante])
    db.flush()
    headers = _headers(client, superadmin.username)

    enrolar = client.post(
        "/api/facial/enroll",
        headers=headers,
        data={"estudiante_id": str(estudiante.id)},
        files=_imagenes(),
    )
    assert enrolar.status_code == 403

    verificar = client.post(
        "/api/facial/verify",
        headers=headers,
        data={"estudiante_id": str(estudiante.id)},
        files={"imagen": ("f.jpg", b"contenido", "image/jpeg")},
    )
    assert verificar.status_code == 403
    assert (
        db.query(modelos.Rostro)
        .filter(modelos.Rostro.estudiante_id == estudiante.id)
        .count()
        == 0
    )
    assert (
        db.query(modelos.IntentoVerificacion)
        .filter(modelos.IntentoVerificacion.estudiante_id == estudiante.id)
        .count()
        == 0
    )


def test_verify_registra_intento_y_audita(client, db, superadmin, contexto, monkeypatch):
    db.add(
        modelos.Rostro(
            estudiante_id=contexto.estudiante.id,
            embedding=EMBEDDING,
            version_modelo=motor.VERSION_MODELO,
            calidad=0.9,
        )
    )
    db.flush()
    monkeypatch.setattr(
        motor,
        "verificar",
        lambda contenido, embeddings: Verificacion(ResultadoVerificacion.exitoso, 0.91, 0.3, None),
    )
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        "/api/facial/verify",
        headers=headers,
        data={"estudiante_id": str(contexto.estudiante.id)},
        files={"imagen": ("f.jpg", b"contenido", "image/jpeg")},
    )
    assert respuesta.status_code == 200, respuesta.text
    data = respuesta.json()
    assert data["resultado"] == "exitoso"
    assert data["similitud"] == 0.91
    assert "embedding" not in data
    assert "imagen" not in data

    intento = (
        db.query(modelos.IntentoVerificacion)
        .filter(modelos.IntentoVerificacion.estudiante_id == contexto.estudiante.id)
        .one()
    )
    assert intento.estudiante_id == contexto.estudiante.id
    assert intento.resultado == ResultadoVerificacion.exitoso
    assert float(intento.similitud) == pytest.approx(0.91)

    auditoria = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.accion == "verificacion_facial",
            modelos.Auditoria.entidad_id == contexto.estudiante.id,
        )
        .one()
    )
    assert "embedding" not in str(auditoria.detalle)
    assert "imagen" not in str(auditoria.detalle)


def test_get_y_delete_rostros(client, db, superadmin, contexto):
    db.add(
        modelos.Rostro(
            estudiante_id=contexto.estudiante.id,
            embedding=EMBEDDING,
            version_modelo=motor.VERSION_MODELO,
            calidad=0.9,
        )
    )
    db.flush()
    headers = _headers(client, superadmin.username)

    consulta = client.get(
        f"/api/facial/rostros/{contexto.estudiante.id}",
        headers=headers,
    )
    assert consulta.status_code == 200, consulta.text
    assert len(consulta.json()) == 1
    assert "embedding" not in consulta.json()[0]

    borrado = client.delete(
        f"/api/facial/rostros/{contexto.estudiante.id}",
        headers=headers,
    )
    assert borrado.status_code == 200, borrado.text
    assert (
        db.query(modelos.Rostro)
        .filter(modelos.Rostro.estudiante_id == contexto.estudiante.id)
        .count()
        == 0
    )
    auditoria = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.accion == "borrado_rostros",
            modelos.Auditoria.entidad_id == contexto.estudiante.id,
        )
        .one()
    )
    assert auditoria.detalle["registros"] == 1


def test_revocar_consentimiento_y_baja_borran_rostros(client, db, superadmin, contexto):
    for _ in range(2):
        db.add(
            modelos.Rostro(
                estudiante_id=contexto.estudiante.id,
                embedding=EMBEDDING,
                version_modelo=motor.VERSION_MODELO,
                calidad=0.9,
            )
        )
    db.flush()
    headers = _headers(client, superadmin.username)

    revocacion = client.post(
        f"/api/estudiantes/{contexto.estudiante.id}/consentimiento",
        headers=headers,
        json={"aceptado": False, "version_politica": "v1"},
    )
    assert revocacion.status_code == 200, revocacion.text
    assert (
        db.query(modelos.Rostro)
        .filter(modelos.Rostro.estudiante_id == contexto.estudiante.id)
        .count()
        == 0
    )

    db.add(
        modelos.Rostro(
            estudiante_id=contexto.estudiante.id,
            embedding=EMBEDDING,
            version_modelo=motor.VERSION_MODELO,
            calidad=0.9,
        )
    )
    db.flush()
    baja = client.post(
        f"/api/estudiantes/{contexto.estudiante.id}/baja",
        headers=headers,
        json={"motivo": "Baja definitiva"},
    )
    assert baja.status_code == 200, baja.text
    assert (
        db.query(modelos.Rostro)
        .filter(modelos.Rostro.estudiante_id == contexto.estudiante.id)
        .count()
        == 0
    )
