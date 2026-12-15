from datetime import UTC, datetime, timedelta
from uuid import uuid4

from conftest import CLAVE

from app import modelos
from app.modelos import ResultadoVerificacion


def _headers(client, username: str) -> dict[str, str]:
    respuesta = client.post("/api/auth/login", json={"username": username, "password": CLAVE})
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


def _intento(db, cafeteria, *, resultado=ResultadoVerificacion.fallido, fecha_hora=None):
    sufijo = uuid4().hex[:8]
    estudiante = modelos.Estudiante(matricula=f"I{sufijo}", nombres="Intento", apellidos="Prueba")
    db.add(estudiante)
    db.flush()
    intento = modelos.IntentoVerificacion(
        estudiante_id=estudiante.id,
        cafeteria_id=cafeteria.id,
        fecha_hora=fecha_hora or datetime.now(UTC),
        resultado=resultado,
        similitud=0.42,
        motivo="Prueba",
    )
    db.add(intento)
    db.flush()
    return intento


def test_lista_intentos_con_filtros(client, db, superadmin):
    sufijo = uuid4().hex[:8]
    cafeteria = modelos.Cafeteria(nombre=f"Cafetería intentos {sufijo}")
    db.add(cafeteria)
    db.flush()
    fallido = _intento(db, cafeteria)
    _intento(db, cafeteria, resultado=ResultadoVerificacion.exitoso)
    headers = _headers(client, superadmin.username)

    respuesta = client.get(
        "/api/asistencia/intentos",
        params={"resultado": "fallido", "cafeteria_id": cafeteria.id},
        headers=headers,
    )

    assert respuesta.status_code == 200, respuesta.text
    ids = [item["id"] for item in respuesta.json()]
    assert fallido.id in ids
    assert all(item["resultado"] == "fallido" for item in respuesta.json())


def test_cafeteria_solo_ve_sus_intentos(client, db, usuario_cafeteria):
    usuario, cafeteria = usuario_cafeteria
    propia = _intento(db, cafeteria)
    otra = modelos.Cafeteria(nombre=f"Otra cafetería {uuid4().hex[:8]}")
    db.add(otra)
    db.flush()
    ajena = _intento(db, otra)
    headers = _headers(client, usuario.username)

    respuesta = client.get("/api/asistencia/intentos", headers=headers)

    assert respuesta.status_code == 200, respuesta.text
    ids = [item["id"] for item in respuesta.json()]
    assert propia.id in ids
    assert ajena.id not in ids


def test_filtro_por_rango_de_fechas(client, db, superadmin):
    sufijo = uuid4().hex[:8]
    cafeteria = modelos.Cafeteria(nombre=f"Cafetería fechas {sufijo}")
    db.add(cafeteria)
    db.flush()
    objetivo = datetime(2026, 12, 7, 15, 30, tzinfo=UTC)
    dentro = _intento(db, cafeteria, fecha_hora=objetivo)
    _intento(db, cafeteria, fecha_hora=objetivo - timedelta(days=2))
    headers = _headers(client, superadmin.username)

    respuesta = client.get(
        "/api/asistencia/intentos",
        params={
            "fecha_desde": "2026-12-07",
            "fecha_hasta": "2026-12-07",
            "cafeteria_id": cafeteria.id,
        },
        headers=headers,
    )

    assert respuesta.status_code == 200, respuesta.text
    assert [item["id"] for item in respuesta.json()] == [dentro.id]
