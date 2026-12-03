from uuid import uuid4

from conftest import CLAVE

from app import modelos


def _headers(client, username: str) -> dict[str, str]:
    respuesta = client.post("/api/auth/login", json={"username": username, "password": CLAVE})
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


def _estudiante(db):
    sufijo = uuid4().hex[:8]
    estudiante = modelos.Estudiante(matricula=f"M{sufijo}", nombres="Consentimiento", apellidos="Prueba")
    db.add(estudiante)
    db.flush()
    return estudiante


def test_registrar_y_consultar_consentimiento(client, db, superadmin):
    estudiante = _estudiante(db)
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        f"/api/estudiantes/{estudiante.id}/consentimiento",
        json={"aceptado": True, "version_politica": "v1"},
        headers=headers,
    )
    assert respuesta.status_code == 200, respuesta.text
    data = respuesta.json()
    assert data["aceptado"] is True
    assert data["fecha_aceptacion"] is not None
    assert data["version_politica"] == "v1"

    consulta = client.get(f"/api/estudiantes/{estudiante.id}/consentimiento", headers=headers)
    assert consulta.status_code == 200
    assert consulta.json()["aceptado"] is True


def test_revocar_consentimiento_no_duplica(client, db, superadmin):
    estudiante = _estudiante(db)
    headers = _headers(client, superadmin.username)
    url = f"/api/estudiantes/{estudiante.id}/consentimiento"

    primera = client.post(
        url,
        json={"aceptado": True, "version_politica": "v1"},
        headers=headers,
    )
    assert primera.status_code == 200, primera.text

    segunda = client.post(
        url,
        json={"aceptado": False, "version_politica": "v1"},
        headers=headers,
    )
    assert segunda.status_code == 200, segunda.text
    assert segunda.json()["aceptado"] is False
    assert segunda.json()["fecha_aceptacion"] is None

    registros = (
        db.query(modelos.Consentimiento)
        .filter(modelos.Consentimiento.estudiante_id == estudiante.id)
        .all()
    )
    assert len(registros) == 1


def test_consentimiento_estudiante_inexistente(client, superadmin):
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        "/api/estudiantes/999999/consentimiento",
        json={"aceptado": True},
        headers=headers,
    )
    assert respuesta.status_code == 404
