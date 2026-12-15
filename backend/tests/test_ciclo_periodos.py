from datetime import date, timedelta
from uuid import uuid4

from conftest import CLAVE

from app import modelos
from app.seguridad import hash_password


def _headers(client, username: str) -> dict[str, str]:
    respuesta = client.post("/api/auth/login", json={"username": username, "password": CLAVE})
    assert respuesta.status_code == 200, respuesta.text
    return {"Authorization": f"Bearer {respuesta.json()['access_token']}"}


def _periodo(db, *, nombre=None, activo=False, cerrado=False, inicio=None, fin=None):
    sufijo = uuid4().hex[:8]
    hoy = date.today()
    periodo = modelos.Periodo(
        nombre=nombre or f"Periodo {sufijo}",
        fecha_inicio=inicio or (hoy - timedelta(days=10)),
        fecha_fin=fin or (hoy + timedelta(days=40)),
        max_faltas=6,
        umbral_alerta=5,
        activo=activo,
        cerrado_en=(hoy - timedelta(days=1)) if cerrado else None,
    )
    db.add(periodo)
    db.flush()
    return periodo


def _cafeteria(db, nombre=None):
    cafeteria = modelos.Cafeteria(nombre=nombre or f"Caf {uuid4().hex[:8]}", activa=True)
    db.add(cafeteria)
    db.flush()
    return cafeteria


def test_crear_periodo_borrador_copia_cupos(client, db, superadmin):
    origen = (
        db.query(modelos.Periodo)
        .order_by(modelos.Periodo.activo.desc(), modelos.Periodo.fecha_inicio.desc(), modelos.Periodo.id.desc())
        .first()
    )
    cafeteria = db.query(modelos.Cafeteria).filter(modelos.Cafeteria.activa.is_(True)).first() or _cafeteria(db)
    if origen is None:
        origen = _periodo(db, nombre=f"Origen {uuid4().hex[:6]}", cerrado=True)
    relacion = db.get(modelos.PeriodoCafeteria, (origen.id, cafeteria.id))
    if relacion is None:
        relacion = modelos.PeriodoCafeteria(periodo_id=origen.id, cafeteria_id=cafeteria.id, cupo=77)
        db.add(relacion)
    else:
        relacion.cupo = 77
    db.flush()
    headers = _headers(client, superadmin.username)

    respuesta = client.post(
        "/api/periodos",
        json={
            "nombre": f"Nuevo {uuid4().hex[:6]}",
            "fecha_inicio": date.today().isoformat(),
            "fecha_fin": (date.today() + timedelta(days=30)).isoformat(),
            "max_faltas": 6,
            "umbral_alerta": 5,
        },
        headers=headers,
    )

    assert respuesta.status_code == 201, respuesta.text
    data = respuesta.json()
    assert data["activo"] is False
    assert data["cerrado_en"] is None
    cupos = client.get(f"/api/periodos/{data['id']}/cafeterias", headers=headers).json()
    fila = next(item for item in cupos if item["cafeteria_id"] == cafeteria.id)
    assert fila["cupo"] == 77


def test_activar_periodo_cierra_anterior_y_finaliza_becas(client, db, superadmin):
    anterior = _periodo(db, activo=True)
    cafeteria = db.query(modelos.Cafeteria).first() or _cafeteria(db)
    db.add(modelos.PeriodoCafeteria(periodo_id=anterior.id, cafeteria_id=cafeteria.id, cupo=10))
    estudiante = modelos.Estudiante(matricula=f"M{uuid4().hex[:8]}", nombres="Ana", apellidos="Prueba")
    db.add(estudiante)
    db.flush()
    beca = modelos.Beca(estudiante_id=estudiante.id, periodo_id=anterior.id, cafeteria_id=cafeteria.id, estatus=modelos.EstatusBeca.activa)
    db.add(beca)
    db.flush()
    alerta = modelos.Alerta(beca_id=beca.id, tipo=modelos.TipoAlerta.riesgo, estatus=modelos.EstatusAlerta.pendiente)
    entrada = modelos.ListaEspera(periodo_id=anterior.id, nombres="Espera", apellidos="Uno", estatus=modelos.EstatusLista.esperando)
    db.add_all([alerta, entrada])
    db.flush()

    nuevo = _periodo(db, activo=False, inicio=date.today() - timedelta(days=1), fin=date.today() + timedelta(days=30))
    db.add(modelos.PeriodoCafeteria(periodo_id=nuevo.id, cafeteria_id=cafeteria.id, cupo=10))
    db.flush()

    headers = _headers(client, superadmin.username)
    respuesta = client.post(f"/api/periodos/{nuevo.id}/activar", headers=headers)

    assert respuesta.status_code == 200, respuesta.text
    data = respuesta.json()
    assert data["periodo"]["activo"] is True
    assert data["cierre_anterior"]["becas_finalizadas"] == 1
    assert data["cierre_anterior"]["alertas_atendidas"] == 1
    assert data["cierre_anterior"]["lista_espera_descartada"] == 1
    db.refresh(anterior)
    db.refresh(beca)
    db.refresh(alerta)
    db.refresh(entrada)
    assert anterior.activo is False
    assert anterior.cerrado_en is not None
    assert beca.estatus == modelos.EstatusBeca.finalizada
    assert beca.fecha_finalizacion is not None
    assert alerta.estatus == modelos.EstatusAlerta.atendida
    assert entrada.estatus == modelos.EstatusLista.descartado


def test_admin_no_puede_activar_ni_cerrar(client, db, superadmin):
    # crear admin real
    admin = modelos.Usuario(
        username=f"admin-{uuid4().hex[:8]}",
        password_hash=hash_password(CLAVE),
        nombre="Admin",
        rol=modelos.Rol.admin,
        activo=True,
    )
    db.add(admin)
    db.flush()
    periodo = _periodo(db, activo=True)
    cafeteria = db.query(modelos.Cafeteria).first() or _cafeteria(db)
    db.add(modelos.PeriodoCafeteria(periodo_id=periodo.id, cafeteria_id=cafeteria.id, cupo=10))
    db.flush()
    headers = _headers(client, admin.username)

    activar = client.post(f"/api/periodos/{periodo.id}/activar", headers=headers)
    cerrar = client.post(f"/api/periodos/{periodo.id}/cerrar", headers=headers)
    assert activar.status_code == 403
    assert cerrar.status_code == 403


def test_crud_parciales_y_validaciones(client, db, superadmin):
    periodo = _periodo(db, activo=False)
    periodo_id = periodo.id
    inicio = periodo.fecha_inicio.isoformat()
    headers = _headers(client, superadmin.username)

    creado = client.post(
        f"/api/periodos/{periodo_id}/parciales",
        json={"numero": 1, "fecha_inicio": inicio, "fecha_fin": (periodo.fecha_inicio + timedelta(days=10)).isoformat()},
        headers=headers,
    )
    assert creado.status_code == 201, creado.text
    parcial_id = creado.json()["id"]

    duplicado = client.post(
        f"/api/periodos/{periodo_id}/parciales",
        json={"numero": 1, "fecha_inicio": inicio, "fecha_fin": (periodo.fecha_inicio + timedelta(days=5)).isoformat()},
        headers=headers,
    )
    assert duplicado.status_code == 409

    fuera = client.post(
        f"/api/periodos/{periodo_id}/parciales",
        json={"numero": 2, "fecha_inicio": (periodo.fecha_fin + timedelta(days=1)).isoformat(), "fecha_fin": (periodo.fecha_fin + timedelta(days=2)).isoformat()},
        headers=headers,
    )
    assert fuera.status_code == 422

    actualizado = client.patch(
        f"/api/periodos/{periodo_id}/parciales/{parcial_id}",
        json={"fecha_fin": (periodo.fecha_inicio + timedelta(days=12)).isoformat()},
        headers=headers,
    )
    assert actualizado.status_code == 200
    assert actualizado.json()["fecha_fin"] == (periodo.fecha_inicio + timedelta(days=12)).isoformat()

    borrado = client.delete(f"/api/periodos/{periodo_id}/parciales/{parcial_id}", headers=headers)
    assert borrado.status_code == 200


def test_periodo_cerrado_no_se_edita(client, db, superadmin):
    periodo = _periodo(db, cerrado=True)
    cafeteria = db.query(modelos.Cafeteria).first() or _cafeteria(db)
    db.add(modelos.PeriodoCafeteria(periodo_id=periodo.id, cafeteria_id=cafeteria.id, cupo=10))
    db.flush()
    headers = _headers(client, superadmin.username)

    respuesta = client.patch(f"/api/periodos/{periodo.id}", json={"nombre": "X"}, headers=headers)
    assert respuesta.status_code == 409

    cupo = client.patch(f"/api/periodos/{periodo.id}/cafeterias/{cafeteria.id}/cupo", json={"cupo": 20}, headers=headers)
    assert cupo.status_code == 409
