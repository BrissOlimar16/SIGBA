from datetime import date, time, timedelta
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app import modelos
from app.database import engine, get_db
from app.main import app
from app.seguridad import hash_password

CLAVE = "clave-test"


@pytest.fixture()
def db():
    connection = engine.connect()
    transaction = connection.begin()
    sesion = Session(bind=connection, join_transaction_mode="create_savepoint")
    try:
        yield sesion
    finally:
        sesion.close()
        transaction.rollback()
        connection.close()


@pytest.fixture()
def client(db):
    def override_get_db():
        yield db

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as prueba:
        yield prueba
    app.dependency_overrides.clear()


@pytest.fixture()
def superadmin(db):
    usuario = modelos.Usuario(
        username=f"super-{uuid4().hex[:8]}",
        password_hash=hash_password(CLAVE),
        nombre="Superadmin Prueba",
        rol=modelos.Rol.superadmin,
    )
    db.add(usuario)
    db.flush()
    return usuario


@pytest.fixture()
def usuario_cafeteria(db):
    cafeteria = modelos.Cafeteria(nombre=f"Cafeteria test {uuid4().hex[:8]}")
    db.add(cafeteria)
    db.flush()
    usuario = modelos.Usuario(
        username=f"cafe-{uuid4().hex[:8]}",
        password_hash=hash_password(CLAVE),
        nombre="Cafeteria Prueba",
        rol=modelos.Rol.cafeteria,
        cafeteria_id=cafeteria.id,
    )
    db.add(usuario)
    db.flush()
    return usuario, cafeteria


@pytest.fixture()
def permiso_setup(db):
    sufijo = uuid4().hex[:8]
    cafeteria = modelos.Cafeteria(nombre=f"Cafeteria {sufijo}")
    periodo = modelos.Periodo(
        nombre=f"Periodo {sufijo}",
        fecha_inicio=date.today() - timedelta(days=30),
        fecha_fin=date.today() + timedelta(days=30),
    )
    estudiante = modelos.Estudiante(matricula=f"M{sufijo}", nombres="Estudiante Prueba")
    tipo_servicio = (
        db.query(modelos.TipoServicio)
        .filter(modelos.TipoServicio.nombre == modelos.NombreServicio.comida)
        .first()
    )
    if tipo_servicio is None:
        tipo_servicio = modelos.TipoServicio(
            nombre=modelos.NombreServicio.comida,
            hora_inicio=time(13, 0),
            hora_fin=time(15, 30),
        )
        db.add(tipo_servicio)

    db.add_all([cafeteria, periodo, estudiante])
    db.flush()

    beca = modelos.Beca(
        estudiante_id=estudiante.id,
        periodo_id=periodo.id,
        cafeteria_id=cafeteria.id,
    )
    db.add(beca)
    db.flush()

    falta = modelos.Falta(
        beca_id=beca.id,
        tipo_servicio_id=tipo_servicio.id,
        fecha=date.today(),
    )
    db.add(falta)
    db.flush()

    permiso = modelos.Permiso(
        beca_id=beca.id,
        falta_id=falta.id,
        motivo="Prueba",
    )
    db.add(permiso)
    db.flush()
    return SimpleNamespace(
        cafeteria=cafeteria,
        periodo=periodo,
        estudiante=estudiante,
        tipo_servicio=tipo_servicio,
        beca=beca,
        falta=falta,
        permiso=permiso,
    )
