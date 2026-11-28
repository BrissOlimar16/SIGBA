from conftest import CLAVE

from app import modelos


def _headers(client, username):
    respuesta = client.post(
        "/api/auth/login",
        json={"username": username, "password": CLAVE},
    )
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


def test_alta_estudiante_crea_credencial_ficha(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    respuesta = client.post(
        "/api/estudiantes",
        headers=headers,
        json={
            "matricula": "20261234",
            "nombres": "Ana",
            "apellidos": "Pérez",
            "carrera_codigo": "LGE",
            "codigo_lector": "1234567890",
        },
    )
    assert respuesta.status_code == 201, respuesta.text
    estudiante_id = respuesta.json()["id"]

    credencial = (
        db.query(modelos.Credencial)
        .filter(modelos.Credencial.estudiante_id == estudiante_id)
        .one()
    )
    assert credencial.codigo_lector == "1234567890"
    assert credencial.tipo == modelos.TipoCredencial.ficha
    assert credencial.activa is True


def test_cambio_de_credencial_conserva_historial(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    alta = client.post(
        "/api/estudiantes",
        headers=headers,
        json={
            "matricula": "20261235",
            "nombres": "Luis",
            "codigo_lector": "1111111111",
        },
    )
    assert alta.status_code == 201, alta.text
    estudiante_id = alta.json()["id"]

    cambio = client.post(
        f"/api/estudiantes/{estudiante_id}/credenciales",
        headers=headers,
        json={"codigo_lector": "2222222222", "tipo": "credencial"},
    )
    assert cambio.status_code == 200, cambio.text
    assert cambio.json()["codigo_lector"] == "2222222222"

    credenciales = (
        db.query(modelos.Credencial)
        .filter(modelos.Credencial.estudiante_id == estudiante_id)
        .order_by(modelos.Credencial.id)
        .all()
    )
    assert [c.activa for c in credenciales] == [False, True]
    assert credenciales[1].tipo == modelos.TipoCredencial.credencial
