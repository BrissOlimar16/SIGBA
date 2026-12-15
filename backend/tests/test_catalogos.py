from datetime import date, time, timedelta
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


def test_actualizar_periodo_y_validar_umbral(client, db, superadmin):
    _, periodo, _ = _contexto(db)
    headers = _headers(client, superadmin.username)

    respuesta = client.patch(
        f"/api/periodos/{periodo.id}",
        json={"nombre": f"{periodo.nombre} editado", "max_faltas": 7, "umbral_alerta": 6},
        headers=headers,
    )
    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["max_faltas"] == 7
    assert respuesta.json()["umbral_alerta"] == 6

    invalido = client.patch(
        f"/api/periodos/{periodo.id}",
        json={"max_faltas": 3, "umbral_alerta": 4},
        headers=headers,
    )
    assert invalido.status_code == 422


def test_listar_parciales(client, db, superadmin):
    _, periodo, _ = _contexto(db)
    db.add(
        modelos.Parcial(
            periodo_id=periodo.id,
            numero=1,
            fecha_inicio=periodo.fecha_inicio,
            fecha_fin=periodo.fecha_inicio + timedelta(days=10),
        )
    )
    db.flush()
    headers = _headers(client, superadmin.username)

    respuesta = client.get(f"/api/periodos/{periodo.id}/parciales", headers=headers)
    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()[0]["numero"] == 1


def test_horarios_por_cafeteria(client, db, superadmin):
    cafeteria, _, _ = _contexto(db)
    tipo = db.query(modelos.TipoServicio).first()
    if tipo is None:
        tipo = modelos.TipoServicio(
            nombre=modelos.NombreServicio.comida,
            hora_inicio=time(13, 0),
            hora_fin=time(15, 30),
        )
        db.add(tipo)
        db.flush()
    db.add(
        modelos.HorarioCafeteria(
            cafeteria_id=cafeteria.id,
            tipo_servicio_id=tipo.id,
            hora_inicio=time(7, 30),
            hora_fin=time(12, 0),
        )
    )
    db.flush()
    headers = _headers(client, superadmin.username)

    listado = client.get(f"/api/cafeterias/{cafeteria.id}/horarios", headers=headers)
    assert listado.status_code == 200, listado.text
    assert listado.json()[0]["hora_inicio"] == "07:30"

    actualizado = client.patch(
        f"/api/cafeterias/{cafeteria.id}/horarios/{tipo.id}",
        json={"hora_inicio": "08:00", "hora_fin": "11:30"},
        headers=headers,
    )
    assert actualizado.status_code == 200, actualizado.text
    assert actualizado.json()["hora_inicio"] == "08:00"

    invalido = client.patch(
        f"/api/cafeterias/{cafeteria.id}/horarios/{tipo.id}",
        json={"hora_inicio": "12:00", "hora_fin": "11:30"},
        headers=headers,
    )
    assert invalido.status_code == 422
