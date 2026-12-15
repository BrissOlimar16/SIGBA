from datetime import date, timedelta
from types import SimpleNamespace
from uuid import uuid4

from conftest import CLAVE

from app import modelos
from app.modelos import EstatusBeca


def _headers(client, username):
    respuesta = client.post("/api/auth/login", json={"username": username, "password": CLAVE})
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


def _contexto(db, *, cafeteria=None, estatus=EstatusBeca.activa):
    sufijo = uuid4().hex[:8]
    if cafeteria is None:
        cafeteria = modelos.Cafeteria(nombre=f"Cafetería {sufijo}")
        db.add(cafeteria)
    periodo = modelos.Periodo(
        nombre=f"Periodo {sufijo}",
        fecha_inicio=date.today() - timedelta(days=1),
        fecha_fin=date.today() + timedelta(days=1),
        activo=True,
    )
    codigo = f"{uuid4().int % 10**10:010d}"
    estudiante = modelos.Estudiante(
        matricula=f"M{sufijo}",
        nombres="Ana",
        apellidos="Pérez",
        codigo_lector=codigo,
    )
    db.add_all([periodo, estudiante])
    db.flush()
    credencial = modelos.Credencial(
        estudiante_id=estudiante.id,
        codigo_lector=codigo,
        tipo=modelos.TipoCredencial.credencial,
    )
    beca = modelos.Beca(
        estudiante_id=estudiante.id,
        periodo_id=periodo.id,
        cafeteria_id=cafeteria.id,
        estatus=estatus,
    )
    db.add_all([credencial, beca])
    db.flush()
    return SimpleNamespace(
        cafeteria=cafeteria,
        periodo=periodo,
        estudiante=estudiante,
        credencial=credencial,
        beca=beca,
        codigo=codigo,
    )


def test_resolver_credencial_valida(client, db, superadmin):
    contexto = _contexto(db)
    headers = _headers(client, superadmin.username)

    respuesta = client.get(
        "/api/estudiantes/resolver-credencial",
        params={"codigo": contexto.codigo},
        headers=headers,
    )
    assert respuesta.status_code == 200, respuesta.text
    data = respuesta.json()
    assert data["estudiante_id"] == contexto.estudiante.id
    assert data["matricula"] == contexto.estudiante.matricula
    assert data["nombre_completo"] == "Ana Pérez"
    assert data["codigo_lector"] == contexto.codigo
    assert data["activo"] is True
    assert data["beca_id"] == contexto.beca.id
    assert data["cafeteria_id"] == contexto.cafeteria.id
    assert data["cafeteria_nombre"] == contexto.cafeteria.nombre
    assert data["mensaje"]


def test_resolver_credencial_404(client, db, superadmin):
    _contexto(db)
    headers = _headers(client, superadmin.username)

    ausente = client.get(
        "/api/estudiantes/resolver-credencial",
        params={"codigo": "0000000000"},
        headers=headers,
    )
    assert ausente.status_code == 404

    invalido = client.get(
        "/api/estudiantes/resolver-credencial",
        params={"codigo": "12345"},
        headers=headers,
    )
    assert invalido.status_code == 404


def test_resolver_credencial_409_sin_beca_vigente(client, db, superadmin):
    contexto = _contexto(db, estatus=EstatusBeca.cancelada)
    headers = _headers(client, superadmin.username)

    respuesta = client.get(
        "/api/estudiantes/resolver-credencial",
        params={"codigo": contexto.codigo},
        headers=headers,
    )
    assert respuesta.status_code == 409
    assert respuesta.json()["detail"]["mensaje"] == "Sin beca vigente para el periodo/cafetería"


def test_resolver_credencial_409_otra_cafeteria(client, db, usuario_cafeteria):
    usuario, _ = usuario_cafeteria
    contexto = _contexto(db)
    headers = _headers(client, usuario.username)

    respuesta = client.get(
        "/api/estudiantes/resolver-credencial",
        params={"codigo": contexto.codigo},
        headers=headers,
    )
    assert respuesta.status_code == 409


def test_resolver_admin_usa_cafeteria_seleccionada(client, db, superadmin):
    sufijo = uuid4().hex[:8]
    cafeteria_a = modelos.Cafeteria(nombre=f"Cafetería A {sufijo}")
    cafeteria_b = modelos.Cafeteria(nombre=f"Cafetería B {sufijo}")
    db.add_all([cafeteria_a, cafeteria_b])
    db.flush()
    contexto = _contexto(db, cafeteria=cafeteria_a)
    headers = _headers(client, superadmin.username)

    valida = client.get(
        "/api/estudiantes/resolver-credencial",
        params={"codigo": contexto.codigo, "cafeteria_id": cafeteria_a.id},
        headers=headers,
    )
    assert valida.status_code == 200, valida.text
    assert valida.json()["cafeteria_id"] == cafeteria_a.id

    otra = client.get(
        "/api/estudiantes/resolver-credencial",
        params={"codigo": contexto.codigo, "cafeteria_id": cafeteria_b.id},
        headers=headers,
    )
    assert otra.status_code == 409
    assert otra.json()["detail"]["cafeteria_id"] == cafeteria_b.id
