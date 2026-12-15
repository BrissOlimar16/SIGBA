from uuid import uuid4

from conftest import CLAVE

from app import modelos


def _headers(client, username):
    respuesta = client.post(
        "/api/auth/login",
        json={"username": username, "password": CLAVE},
    )
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


def _datos(rol="admin", cafeteria_id=None):
    sufijo = uuid4().hex[:8]
    return {
        "username": f"user-{sufijo}",
        "password": "secreto123",
        "nombre": "Usuario Prueba",
        "rol": rol,
        "cafeteria_id": cafeteria_id,
    }


def test_listar_usuarios_requiere_rol_administrativo(client, superadmin, usuario_cafeteria):
    headers = _headers(client, superadmin.username)
    respuesta = client.get("/api/usuarios", headers=headers)
    assert respuesta.status_code == 200, respuesta.text
    assert any(item["id"] == superadmin.id for item in respuesta.json())

    usuario, _ = usuario_cafeteria
    denegado = client.get("/api/usuarios", headers=_headers(client, usuario.username))
    assert denegado.status_code == 403


def test_crear_y_actualizar_usuario(client, db, superadmin, usuario_cafeteria):
    headers = _headers(client, superadmin.username)
    _, cafeteria = usuario_cafeteria

    creado = client.post("/api/usuarios", json=_datos(), headers=headers)
    assert creado.status_code == 201, creado.text
    usuario_id = creado.json()["id"]

    sin_cafeteria = client.patch(
        f"/api/usuarios/{usuario_id}",
        json={"rol": "cafeteria"},
        headers=headers,
    )
    assert sin_cafeteria.status_code == 422

    actualizado = client.patch(
        f"/api/usuarios/{usuario_id}",
        json={"rol": "cafeteria", "cafeteria_id": cafeteria.id, "password": "nueva1234"},
        headers=headers,
    )
    assert actualizado.status_code == 200, actualizado.text
    assert actualizado.json()["rol"] == "cafeteria"
    assert actualizado.json()["cafeteria_id"] == cafeteria.id

    login = client.post(
        "/api/auth/login",
        json={"username": creado.json()["username"], "password": "nueva1234"},
    )
    assert login.status_code == 200, login.text
    auditorias = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.entidad == "usuarios",
            modelos.Auditoria.entidad_id == usuario_id,
            modelos.Auditoria.accion.in_(["alta_usuario", "edicion_usuario"]),
        )
        .all()
    )
    assert {a.accion for a in auditorias} == {"alta_usuario", "edicion_usuario"}


def test_usuario_duplicado_y_autodesactivacion(client, superadmin):
    headers = _headers(client, superadmin.username)
    datos = _datos()
    assert client.post("/api/usuarios", json=datos, headers=headers).status_code == 201
    repetido = client.post("/api/usuarios", json=datos, headers=headers)
    assert repetido.status_code == 409

    auto = client.patch(
        f"/api/usuarios/{superadmin.id}",
        json={"activo": False},
        headers=headers,
    )
    assert auto.status_code == 409
