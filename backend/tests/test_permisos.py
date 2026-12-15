from conftest import CLAVE

from app import modelos


def _headers(client, username):
    respuesta = client.post(
        "/api/auth/login",
        json={"username": username, "password": CLAVE},
    )
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


def test_autorizar_permiso_actualiza_falta_y_audita(client, superadmin, permiso_setup, db):
    headers = _headers(client, superadmin.username)
    respuesta = client.post(
        f"/api/permisos/{permiso_setup.permiso.id}/autorizar",
        headers=headers,
    )
    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["estatus"] == "autorizado"

    assert permiso_setup.falta.justificada is True
    assert permiso_setup.falta.permiso_id == permiso_setup.permiso.id
    assert permiso_setup.falta.justificada_por == superadmin.id
    assert permiso_setup.falta.justificada_at is not None

    auditoria = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.entidad == "permisos",
            modelos.Auditoria.entidad_id == permiso_setup.permiso.id,
            modelos.Auditoria.accion == "autorizar_permiso",
        )
        .first()
    )
    assert auditoria is not None


def test_cafeteria_no_puede_autorizar_permiso(client, usuario_cafeteria, permiso_setup):
    usuario, _ = usuario_cafeteria
    headers = _headers(client, usuario.username)
    respuesta = client.post(
        f"/api/permisos/{permiso_setup.permiso.id}/autorizar",
        headers=headers,
    )
    assert respuesta.status_code == 403


def test_permiso_autorizado_no_puede_autorizarse_dos_veces(client, superadmin, permiso_setup):
    headers = _headers(client, superadmin.username)
    primera = client.post(
        f"/api/permisos/{permiso_setup.permiso.id}/autorizar",
        headers=headers,
    )
    assert primera.status_code == 200

    segunda = client.post(
        f"/api/permisos/{permiso_setup.permiso.id}/autorizar",
        headers=headers,
    )
    assert segunda.status_code == 409


def test_rechazar_permiso_no_justifica_falta_y_audita(client, superadmin, permiso_setup, db):
    headers = _headers(client, superadmin.username)
    respuesta = client.post(
        f"/api/permisos/{permiso_setup.permiso.id}/rechazar",
        headers=headers,
    )
    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["estatus"] == "rechazado"

    assert permiso_setup.falta.justificada is False
    assert permiso_setup.falta.permiso_id is None
    auditoria = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.entidad == "permisos",
            modelos.Auditoria.entidad_id == permiso_setup.permiso.id,
            modelos.Auditoria.accion == "rechazar_permiso",
        )
        .first()
    )
    assert auditoria is not None


def test_admin_no_puede_rechazar_permiso(client, db, permiso_setup):
    from uuid import uuid4

    from app import modelos
    from app.seguridad import hash_password

    admin = modelos.Usuario(
        username=f"admin-{uuid4().hex[:8]}",
        password_hash=hash_password(CLAVE),
        nombre="Admin Prueba",
        rol=modelos.Rol.admin,
    )
    db.add(admin)
    db.flush()
    headers = _headers(client, admin.username)
    respuesta = client.post(
        f"/api/permisos/{permiso_setup.permiso.id}/rechazar",
        headers=headers,
    )
    assert respuesta.status_code == 403


def test_permiso_autorizado_no_puede_rechazarse(client, superadmin, permiso_setup):
    headers = _headers(client, superadmin.username)
    primera = client.post(
        f"/api/permisos/{permiso_setup.permiso.id}/autorizar",
        headers=headers,
    )
    assert primera.status_code == 200

    respuesta = client.post(
        f"/api/permisos/{permiso_setup.permiso.id}/rechazar",
        headers=headers,
    )
    assert respuesta.status_code == 409
