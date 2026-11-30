from datetime import date, timedelta
from types import SimpleNamespace
from uuid import uuid4

import pytest
from conftest import CLAVE

from app import modelos


def _headers(client, username: str) -> dict[str, str]:
    respuesta = client.post("/api/auth/login", json={"username": username, "password": CLAVE})
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


@pytest.fixture()
def contexto(db):
    sufijo = uuid4().hex[:8]
    cafeteria = modelos.Cafeteria(nombre=f"Cafeteria {sufijo}")
    periodo = modelos.Periodo(
        nombre=f"Periodo {sufijo}",
        fecha_inicio=date.today() - timedelta(days=30),
        fecha_fin=date.today() + timedelta(days=30),
    )
    db.add_all([cafeteria, periodo])
    db.flush()
    relacion = modelos.PeriodoCafeteria(periodo_id=periodo.id, cafeteria_id=cafeteria.id, cupo=1)
    estudiante = modelos.Estudiante(
        matricula=f"M{sufijo}",
        nombres="Estudiante",
        apellidos="Beca",
        contacto=f"contacto-{sufijo}@local",
    )
    db.add_all([relacion, estudiante])
    db.flush()
    return SimpleNamespace(
        cafeteria=cafeteria,
        periodo=periodo,
        relacion=relacion,
        estudiante=estudiante,
    )


def _nuevo_estudiante(db):
    sufijo = uuid4().hex[:8]
    estudiante = modelos.Estudiante(matricula=f"M{sufijo}", nombres="Segundo", apellidos="Alumno")
    db.add(estudiante)
    db.flush()
    return estudiante


def _cuerpo(contexto, estudiante_id: int) -> dict:
    return {
        "estudiante_id": estudiante_id,
        "periodo_id": contexto.periodo.id,
        "cafeteria_id": contexto.cafeteria.id,
    }


def test_alta_beca(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)

    respuesta = client.post("/api/becas", json=_cuerpo(contexto, contexto.estudiante.id), headers=headers)
    assert respuesta.status_code == 201, respuesta.text
    data = respuesta.json()
    assert data["estatus"] == "activa"
    assert data["fecha_activacion"] is not None

    beca = db.get(modelos.Beca, data["id"])
    assert beca is not None
    auditoria = (
        db.query(modelos.Auditoria)
        .filter(modelos.Auditoria.accion == "alta_beca")
        .filter(modelos.Auditoria.entidad == "becas")
        .first()
    )
    assert auditoria is not None


def test_cupo_lleno_crea_lista_espera(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)

    primera = client.post("/api/becas", json=_cuerpo(contexto, contexto.estudiante.id), headers=headers)
    assert primera.status_code == 201, primera.text

    segundo = _nuevo_estudiante(db)
    segunda = client.post("/api/becas", json=_cuerpo(contexto, segundo.id), headers=headers)
    assert segunda.status_code == 409
    detalle = segunda.json()["detail"]
    assert detalle["mensaje"] == "Cupo lleno"
    assert isinstance(detalle["lista_espera_id"], int)

    entradas = (
        db.query(modelos.ListaEspera)
        .filter(modelos.ListaEspera.periodo_id == contexto.periodo.id)
        .all()
    )
    assert len(entradas) == 1
    assert entradas[0].posicion == 1
    assert entradas[0].estatus == modelos.EstatusLista.esperando


def test_beca_duplicada(client, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    cuerpo = _cuerpo(contexto, contexto.estudiante.id)

    primera = client.post("/api/becas", json=cuerpo, headers=headers)
    assert primera.status_code == 201, primera.text

    segunda = client.post("/api/becas", json=cuerpo, headers=headers)
    assert segunda.status_code == 409
    assert "ya tiene beca" in segunda.json()["detail"]


def test_beca_con_ids_inexistentes(client, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    cuerpo = _cuerpo(contexto, contexto.estudiante.id)
    cuerpo["estudiante_id"] = 999999

    respuesta = client.post("/api/becas", json=cuerpo, headers=headers)
    assert respuesta.status_code == 404
    assert respuesta.json()["detail"] == "Estudiante no encontrado"


def test_gestion_lista_espera(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    entrada = modelos.ListaEspera(
        periodo_id=contexto.periodo.id,
        nombres="Manual",
        apellidos="Alumno",
        matricula=f"M{uuid4().hex[:8]}",
        posicion=7,
    )
    db.add(entrada)
    db.flush()

    respuesta = client.get(f"/api/lista-espera?periodo_id={contexto.periodo.id}", headers=headers)
    assert respuesta.status_code == 200
    assert any(item["id"] == entrada.id for item in respuesta.json())

    respuesta = client.patch(
        f"/api/lista-espera/{entrada.id}",
        json={"posicion": 2, "estatus": "promovido"},
        headers=headers,
    )
    assert respuesta.status_code == 200
    assert respuesta.json()["posicion"] == 2
    assert respuesta.json()["estatus"] == "promovido"
