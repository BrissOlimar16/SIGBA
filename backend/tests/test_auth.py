from conftest import CLAVE


def _login(client, username):
    respuesta = client.post(
        "/api/auth/login",
        json={"username": username, "password": CLAVE},
    )
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def test_login_refresh_y_logout(client, superadmin):
    tokens = _login(client, superadmin.username)
    assert tokens["token_type"] == "bearer"
    assert tokens["access_token"]
    assert tokens["refresh_token"]

    renovados = client.post(
        "/api/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert renovados.status_code == 200, renovados.text
    assert renovados.json()["refresh_token"] != tokens["refresh_token"]

    reutilizado = client.post(
        "/api/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert reutilizado.status_code == 401

    cerrado = client.post(
        "/api/auth/logout",
        headers={"Authorization": f"Bearer {renovados.json()['access_token']}"},
        json={"refresh_token": renovados.json()["refresh_token"]},
    )
    assert cerrado.status_code == 200

    despues_de_cerrar = client.post(
        "/api/auth/refresh",
        json={"refresh_token": renovados.json()["refresh_token"]},
    )
    assert despues_de_cerrar.status_code == 401


def test_login_rechaza_contrasena_incorrecta(client, superadmin):
    respuesta = client.post(
        "/api/auth/login",
        json={"username": superadmin.username, "password": "incorrecta"},
    )
    assert respuesta.status_code == 401
