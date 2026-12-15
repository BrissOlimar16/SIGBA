from datetime import date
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


def _periodo(db):
    sufijo = uuid4().hex[:8]
    periodo = modelos.Periodo(
        nombre=f"Periodo calendario {sufijo}",
        fecha_inicio=date(2026, 1, 1),
        fecha_fin=date(2026, 12, 31),
    )
    db.add(periodo)
    db.flush()
    return periodo


def test_crud_dias_inhabiles(client, db, superadmin):
    periodo = _periodo(db)
    headers = _headers(client, superadmin.username)

    creado = client.post(
        "/api/dias-inhabiles",
        json={
            "periodo_id": periodo.id,
            "fecha_inicio": "2026-12-24",
            "fecha_fin": "2026-12-25",
            "motivo": "Vacaciones",
        },
        headers=headers,
    )
    assert creado.status_code == 201, creado.text
    dia_id = creado.json()["id"]

    listado = client.get(
        "/api/dias-inhabiles",
        params={"periodo_id": periodo.id},
        headers=headers,
    )
    assert listado.status_code == 200
    assert [item["id"] for item in listado.json()] == [dia_id]

    eliminado = client.delete(f"/api/dias-inhabiles/{dia_id}", headers=headers)
    assert eliminado.status_code == 200, eliminado.text
    assert db.get(modelos.DiaInhabil, dia_id) is None
    assert (
        db.query(modelos.Auditoria)
        .filter(modelos.Auditoria.entidad == "dias_inhabiles")
        .count()
        == 2
    )


def test_dia_inhabil_valida_rango_y_periodo(client, db, superadmin):
    periodo = _periodo(db)
    headers = _headers(client, superadmin.username)
    invertido = client.post(
        "/api/dias-inhabiles",
        json={
            "periodo_id": periodo.id,
            "fecha_inicio": "2026-12-25",
            "fecha_fin": "2026-12-24",
        },
        headers=headers,
    )
    assert invertido.status_code == 422

    fuera = client.post(
        "/api/dias-inhabiles",
        json={
            "periodo_id": periodo.id,
            "fecha_inicio": "2027-01-01",
            "fecha_fin": "2027-01-02",
        },
        headers=headers,
    )
    assert fuera.status_code == 422
