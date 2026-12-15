from conftest import CLAVE

from app import modelos


def _headers(client, username):
    respuesta = client.post(
        "/api/auth/login",
        json={"username": username, "password": CLAVE},
    )
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


def test_auditoria_lista_y_filtra(client, db, superadmin, usuario_cafeteria):
    usuario, _ = usuario_cafeteria
    db.add(
        modelos.Auditoria(
            usuario_id=usuario.id,
            accion="evento_prueba",
            entidad="pruebas",
            entidad_id=123,
            detalle={"origen": "test"},
        )
    )
    db.flush()
    headers = _headers(client, superadmin.username)

    listado = client.get("/api/auditoria", headers=headers)
    assert listado.status_code == 200, listado.text
    assert any(item["accion"] == "evento_prueba" for item in listado.json())

    filtrado = client.get(
        "/api/auditoria",
        params={"entidad": "pruebas", "accion": "evento_prueba"},
        headers=headers,
    )
    assert filtrado.status_code == 200
    assert len(filtrado.json()) == 1
    assert filtrado.json()[0]["detalle"] == {"origen": "test"}


def test_auditoria_deniega_cafeteria(client, usuario_cafeteria):
    usuario, _ = usuario_cafeteria
    respuesta = client.get("/api/auditoria", headers=_headers(client, usuario.username))
    assert respuesta.status_code == 403
