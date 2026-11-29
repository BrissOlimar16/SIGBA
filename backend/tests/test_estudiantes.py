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


def _unicos():
    return f"M{uuid4().hex[:8]}", f"{uuid4().int % 10**10:010d}"


def test_alta_estudiante_crea_credencial_ficha(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, codigo_lector = _unicos()
    respuesta = client.post(
        "/api/estudiantes",
        headers=headers,
        json={
            "matricula": matricula,
            "nombres": "Ana",
            "apellidos": "Pérez",
            "carrera_codigo": "LGE",
            "codigo_lector": codigo_lector,
        },
    )
    assert respuesta.status_code == 201, respuesta.text
    estudiante_id = respuesta.json()["id"]

    credencial = (
        db.query(modelos.Credencial)
        .filter(modelos.Credencial.estudiante_id == estudiante_id)
        .one()
    )
    assert credencial.codigo_lector == codigo_lector
    assert credencial.tipo == modelos.TipoCredencial.ficha
    assert credencial.activa is True


def test_cambio_de_credencial_conserva_historial(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, codigo_inicial = _unicos()
    _, codigo_final = _unicos()
    alta = client.post(
        "/api/estudiantes",
        headers=headers,
        json={
            "matricula": matricula,
            "nombres": "Luis",
            "codigo_lector": codigo_inicial,
        },
    )
    assert alta.status_code == 201, alta.text
    estudiante_id = alta.json()["id"]

    cambio = client.post(
        f"/api/estudiantes/{estudiante_id}/credenciales",
        headers=headers,
        json={"codigo_lector": codigo_final, "tipo": "credencial"},
    )
    assert cambio.status_code == 200, cambio.text
    assert cambio.json()["codigo_lector"] == codigo_final

    credenciales = (
        db.query(modelos.Credencial)
        .filter(modelos.Credencial.estudiante_id == estudiante_id)
        .order_by(modelos.Credencial.id)
        .all()
    )
    assert [c.activa for c in credenciales] == [False, True]
    assert credenciales[1].tipo == modelos.TipoCredencial.credencial


def _crear_estudiante(client, headers, matricula, codigo_lector):
    respuesta = client.post(
        "/api/estudiantes",
        headers=headers,
        json={
            "matricula": matricula,
            "nombres": "Ana",
            "apellidos": "Pérez",
            "codigo_lector": codigo_lector,
        },
    )
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


def test_obtener_estudiante_por_id(client, superadmin):
    headers = _headers(client, superadmin.username)
    matricula, codigo_lector = _unicos()
    estudiante_id = _crear_estudiante(client, headers, matricula, codigo_lector)

    respuesta = client.get(f"/api/estudiantes/{estudiante_id}", headers=headers)
    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["matricula"] == matricula

    ausente = client.get("/api/estudiantes/999999", headers=headers)
    assert ausente.status_code == 404


def test_baja_y_reactivacion_auditan(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, codigo_lector = _unicos()
    estudiante_id = _crear_estudiante(client, headers, matricula, codigo_lector)

    baja = client.post(
        f"/api/estudiantes/{estudiante_id}/baja",
        headers=headers,
        json={"motivo": "Baja definitiva"},
    )
    assert baja.status_code == 200, baja.text
    assert baja.json()["activo"] is False

    reactivacion = client.post(
        f"/api/estudiantes/{estudiante_id}/reactivar",
        headers=headers,
    )
    assert reactivacion.status_code == 200, reactivacion.text
    assert reactivacion.json()["activo"] is True

    auditorias = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.entidad == "estudiantes",
            modelos.Auditoria.entidad_id == estudiante_id,
        )
        .order_by(modelos.Auditoria.id)
        .all()
    )
    assert [a.accion for a in auditorias] == ["alta", "baja", "reactivacion"]
    assert auditorias[1].detalle["motivo"] == "Baja definitiva"


def test_alta_rechaza_matricula_duplicada(client, superadmin):
    headers = _headers(client, superadmin.username)
    matricula, codigo_lector = _unicos()
    _, otro_codigo = _unicos()
    _crear_estudiante(client, headers, matricula, codigo_lector)

    duplicado = client.post(
        "/api/estudiantes",
        headers=headers,
        json={
            "matricula": matricula,
            "nombres": "Luis",
            "codigo_lector": otro_codigo,
        },
    )
    assert duplicado.status_code == 409


def test_alta_rechaza_codigo_lector_duplicado(client, superadmin):
    headers = _headers(client, superadmin.username)
    matricula, codigo_lector = _unicos()
    otra_matricula, _ = _unicos()
    _crear_estudiante(client, headers, matricula, codigo_lector)

    duplicado = client.post(
        "/api/estudiantes",
        headers=headers,
        json={
            "matricula": otra_matricula,
            "nombres": "Luis",
            "codigo_lector": codigo_lector,
        },
    )
    assert duplicado.status_code == 409


def test_listado_filtra_por_matricula_codigo_y_estado(client, superadmin):
    headers = _headers(client, superadmin.username)
    matricula1, codigo1 = _unicos()
    matricula2, codigo2 = _unicos()
    _crear_estudiante(client, headers, matricula1, codigo1)
    baja_id = _crear_estudiante(client, headers, matricula2, codigo2)
    baja = client.post(
        f"/api/estudiantes/{baja_id}/baja",
        headers=headers,
        json={"motivo": "Prueba de filtro"},
    )
    assert baja.status_code == 200, baja.text

    por_matricula = client.get(
        "/api/estudiantes",
        params={"matricula": matricula2},
        headers=headers,
    )
    assert [e["matricula"] for e in por_matricula.json()] == [matricula2]

    por_codigo = client.get(
        "/api/estudiantes",
        params={"codigo_lector": codigo1},
        headers=headers,
    )
    assert [e["matricula"] for e in por_codigo.json()] == [matricula1]

    inactivos = client.get(
        "/api/estudiantes",
        params={"activo": False},
        headers=headers,
    )
    matriculas = [e["matricula"] for e in inactivos.json()]
    assert matricula2 in matriculas
    assert matricula1 not in matriculas