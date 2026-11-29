from datetime import date, timedelta
from uuid import uuid4

from conftest import CLAVE

from app import modelos


def _headers(client, username: str) -> dict[str, str]:
    respuesta = client.post("/api/auth/login", json={"username": username, "password": CLAVE})
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


def _contexto(db):
    sufijo = uuid4().hex[:8]
    cafeteria = modelos.Cafeteria(nombre=f"Cafeteria {sufijo}")
    periodo = modelos.Periodo(
        nombre=f"Periodo {sufijo}",
        fecha_inicio=date.today() - timedelta(days=30),
        fecha_fin=date.today() + timedelta(days=30),
    )
    db.add_all([cafeteria, periodo])
    db.flush()
    relacion = modelos.PeriodoCafeteria(periodo_id=periodo.id, cafeteria_id=cafeteria.id, cupo=5)
    db.add(relacion)
    db.flush()
    return cafeteria, periodo, relacion


def test_listar_catalogos(client, db, superadmin):
    cafeteria, periodo, _ = _contexto(db)
    headers = _headers(client, superadmin.username)

    respuesta = client.get("/api/cafeterias", headers=headers)
    assert respuesta.status_code == 200
    assert any(item["nombre"] == cafeteria.nombre for item in respuesta.json())

    respuesta = client.get("/api/periodos", headers=headers)
    assert respuesta.status_code == 200
    assert any(item["nombre"] == periodo.nombre for item in respuesta.json())


def test_listar_cafeterias_de_periodo(client, db, superadmin):
    cafeteria, periodo, _ = _contexto(db)
    headers = _headers(client, superadmin.username)

    respuesta = client.get(f"/api/periodos/{periodo.id}/cafeterias", headers=headers)
    assert respuesta.status_code == 200
    assert respuesta.json() == [{"periodo_id": periodo.id, "cafeteria_id": cafeteria.id, "cupo": 5}]


def test_actualizar_cupo(client, db, superadmin):
    _, periodo, relacion = _contexto(db)
    headers = _headers(client, superadmin.username)

    respuesta = client.patch(
        f"/api/periodos/{periodo.id}/cafeterias/{relacion.cafeteria_id}/cupo",
        json={"cupo": 12},
        headers=headers,
    )
    assert respuesta.status_code == 200
    assert respuesta.json()["cupo"] == 12

    auditoria = (
        db.query(modelos.Auditoria)
        .filter(modelos.Auditoria.accion == "cupo")
        .filter(modelos.Auditoria.entidad == "periodo_cafeteria")
        .first()
    )
    assert auditoria is not None
