from datetime import date, timedelta
from types import SimpleNamespace
from uuid import uuid4

from conftest import CLAVE

from app import modelos
from app.modelos import EstatusAlerta, EstatusBeca, TipoAlerta


def _headers(client, username: str) -> dict[str, str]:
    respuesta = client.post("/api/auth/login", json={"username": username, "password": CLAVE})
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


def _contexto(db, *, tipo=TipoAlerta.baja, estatus_alerta=EstatusAlerta.pendiente):
    sufijo = uuid4().hex[:8]
    cafeteria = modelos.Cafeteria(nombre=f"Cafetería baja {sufijo}")
    periodo = modelos.Periodo(
        nombre=f"Periodo baja {sufijo}",
        fecha_inicio=date.today() - timedelta(days=30),
        fecha_fin=date.today() + timedelta(days=30),
    )
    estudiante = modelos.Estudiante(matricula=f"B{sufijo}", nombres="Baja", apellidos="Prueba")
    db.add_all([cafeteria, periodo, estudiante])
    db.flush()
    beca = modelos.Beca(
        estudiante_id=estudiante.id,
        periodo_id=periodo.id,
        cafeteria_id=cafeteria.id,
        estatus=EstatusBeca.pendiente_baja,
    )
    db.add(beca)
    db.flush()
    alerta = modelos.Alerta(
        beca_id=beca.id,
        tipo=tipo,
        estatus=estatus_alerta,
    )
    db.add(alerta)
    db.flush()
    return SimpleNamespace(beca=beca, alerta=alerta, cafeteria=cafeteria, periodo=periodo)


def test_confirmar_baja_cancela_beca_y_atiende_alerta(client, db, superadmin):
    contexto = _contexto(db)
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        f"/api/alertas/{contexto.alerta.id}/confirmar-baja",
        json={"motivo": "Faltas acumuladas"},
        headers=headers,
    )

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["estatus"] == "atendida"
    assert contexto.beca.estatus == EstatusBeca.cancelada
    assert contexto.beca.motivo == "Faltas acumuladas"
    assert contexto.beca.fecha_cancelacion is not None
    assert contexto.alerta.atendida_por == superadmin.id
    auditoria = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.entidad == "alertas",
            modelos.Auditoria.entidad_id == contexto.alerta.id,
            modelos.Auditoria.accion == "confirmar_baja",
        )
        .first()
    )
    assert auditoria is not None


def test_no_confirma_baja_de_alerta_riesgo(client, db, superadmin):
    contexto = _contexto(db, tipo=TipoAlerta.riesgo)
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        f"/api/alertas/{contexto.alerta.id}/confirmar-baja",
        json={"motivo": "No aplica"},
        headers=headers,
    )

    assert respuesta.status_code == 409
    assert contexto.beca.estatus == EstatusBeca.pendiente_baja


def test_no_confirma_alerta_ya_atendida(client, db, superadmin):
    contexto = _contexto(db, estatus_alerta=EstatusAlerta.atendida)
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        f"/api/alertas/{contexto.alerta.id}/confirmar-baja",
        json={"motivo": "Repetida"},
        headers=headers,
    )

    assert respuesta.status_code == 409
