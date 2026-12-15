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


def test_cancelar_beca_actualiza_estado_y_fecha(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    creada = client.post("/api/becas", json=_cuerpo(contexto, contexto.estudiante.id), headers=headers)
    assert creada.status_code == 201, creada.text
    beca_id = creada.json()["id"]

    respuesta = client.post(
        f"/api/becas/{beca_id}/cancelar",
        json={"motivo": "Cancelación de prueba"},
        headers=headers,
    )

    assert respuesta.status_code == 200, respuesta.text
    data = respuesta.json()
    assert data["estatus"] == "cancelada"
    assert data["fecha_cancelacion"] is not None
    assert data["motivo"] == "Cancelación de prueba"

    beca = db.get(modelos.Beca, beca_id)
    assert beca.estatus == modelos.EstatusBeca.cancelada
    assert beca.fecha_cancelacion is not None
    assert beca.motivo == "Cancelación de prueba"
    auditoria = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.accion == "cancelacion_beca",
            modelos.Auditoria.entidad == "becas",
            modelos.Auditoria.entidad_id == beca_id,
        )
        .one()
    )
    assert auditoria.detalle["motivo"] == "Cancelación de prueba"


def test_reasignar_beca_cambia_cafeteria_y_periodo(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    creada = client.post("/api/becas", json=_cuerpo(contexto, contexto.estudiante.id), headers=headers)
    assert creada.status_code == 201, creada.text
    primera_id = creada.json()["id"]

    sufijo = uuid4().hex[:8]
    segunda_cafeteria = modelos.Cafeteria(nombre=f"Cafetería reasignación {sufijo}")
    db.add(segunda_cafeteria)
    db.flush()
    db.add(
        modelos.PeriodoCafeteria(
            periodo_id=contexto.periodo.id,
            cafeteria_id=segunda_cafeteria.id,
            cupo=1,
        )
    )
    db.commit()

    misma_fila = client.post(
        f"/api/estudiantes/{contexto.estudiante.id}/beca",
        json={"periodo_id": contexto.periodo.id, "cafeteria_id": segunda_cafeteria.id},
        headers=headers,
    )
    assert misma_fila.status_code == 201, misma_fila.text
    assert misma_fila.json()["id"] == primera_id
    assert misma_fila.json()["cafeteria_id"] == segunda_cafeteria.id

    nuevo_periodo = modelos.Periodo(
        nombre=f"Periodo reasignación {sufijo}",
        fecha_inicio=date.today(),
        fecha_fin=date.today() + timedelta(days=30),
    )
    tercera_cafeteria = modelos.Cafeteria(nombre=f"Cafetería periodo {sufijo}")
    db.add_all([nuevo_periodo, tercera_cafeteria])
    db.flush()
    db.add(
        modelos.PeriodoCafeteria(
            periodo_id=nuevo_periodo.id,
            cafeteria_id=tercera_cafeteria.id,
            cupo=1,
        )
    )
    db.commit()

    cambio = client.post(
        f"/api/estudiantes/{contexto.estudiante.id}/beca",
        json={"periodo_id": nuevo_periodo.id, "cafeteria_id": tercera_cafeteria.id},
        headers=headers,
    )
    assert cambio.status_code == 201, cambio.text
    assert cambio.json()["id"] != primera_id
    assert cambio.json()["periodo_id"] == nuevo_periodo.id
    assert cambio.json()["cafeteria_id"] == tercera_cafeteria.id
    assert db.get(modelos.Beca, primera_id).estatus == modelos.EstatusBeca.cancelada

    auditorias = (
        db.query(modelos.Auditoria)
        .filter(modelos.Auditoria.entidad == "becas")
        .order_by(modelos.Auditoria.id)
        .all()
    )
    assert "reasignacion_beca" in [auditoria.accion for auditoria in auditorias]


def test_reasignar_beca_reactiva_fila_historica_de_otro_periodo(
    client, db, superadmin, contexto
):
    headers = _headers(client, superadmin.username)
    creada = client.post("/api/becas", json=_cuerpo(contexto, contexto.estudiante.id), headers=headers)
    assert creada.status_code == 201, creada.text
    primera_id = creada.json()["id"]

    sufijo = uuid4().hex[:8]
    nuevo_periodo = modelos.Periodo(
        nombre=f"Periodo histórico {sufijo}",
        fecha_inicio=date.today(),
        fecha_fin=date.today() + timedelta(days=30),
    )
    nueva_cafeteria = modelos.Cafeteria(nombre=f"Cafetería histórica {sufijo}")
    db.add_all([nuevo_periodo, nueva_cafeteria])
    db.flush()
    db.add(
        modelos.PeriodoCafeteria(
            periodo_id=nuevo_periodo.id,
            cafeteria_id=nueva_cafeteria.id,
            cupo=1,
        )
    )
    historica = modelos.Beca(
        estudiante_id=contexto.estudiante.id,
        periodo_id=nuevo_periodo.id,
        cafeteria_id=nueva_cafeteria.id,
        estatus=modelos.EstatusBeca.cancelada,
    )
    db.add(historica)
    db.commit()

    respuesta = client.post(
        f"/api/estudiantes/{contexto.estudiante.id}/beca",
        json={"periodo_id": nuevo_periodo.id, "cafeteria_id": nueva_cafeteria.id},
        headers=headers,
    )

    assert respuesta.status_code == 201, respuesta.text
    assert respuesta.json()["id"] == historica.id
    assert respuesta.json()["estatus"] == "activa"
    assert db.get(modelos.Beca, primera_id).estatus == modelos.EstatusBeca.cancelada


def test_reasignar_sin_cupo_conserva_beca_anterior(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    creada = client.post("/api/becas", json=_cuerpo(contexto, contexto.estudiante.id), headers=headers)
    assert creada.status_code == 201, creada.text
    primera_id = creada.json()["id"]

    sufijo = uuid4().hex[:8]
    nueva_cafeteria = modelos.Cafeteria(nombre=f"Cafetería sin cupo {sufijo}")
    db.add(nueva_cafeteria)
    db.flush()
    db.add(
        modelos.PeriodoCafeteria(
            periodo_id=contexto.periodo.id,
            cafeteria_id=nueva_cafeteria.id,
            cupo=0,
        )
    )
    db.commit()

    respuesta = client.post(
        f"/api/estudiantes/{contexto.estudiante.id}/beca",
        json={"periodo_id": contexto.periodo.id, "cafeteria_id": nueva_cafeteria.id},
        headers=headers,
    )

    assert respuesta.status_code == 409
    assert "cupo" in str(respuesta.json()["detail"]).lower()
    beca = db.get(modelos.Beca, primera_id)
    assert beca.estatus == modelos.EstatusBeca.activa
    assert beca.cafeteria_id == contexto.cafeteria.id


def test_promover_lista_espera_crea_beca_y_marca_entrada(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    entrada = modelos.ListaEspera(
        periodo_id=contexto.periodo.id,
        nombres="Promovido",
        apellidos="Alumno",
        matricula=contexto.estudiante.matricula,
        posicion=1,
    )
    db.add(entrada)
    db.commit()

    respuesta = client.post(
        f"/api/lista-espera/{entrada.id}/promover",
        json={"cafeteria_id": contexto.cafeteria.id},
        headers=headers,
    )

    assert respuesta.status_code == 201, respuesta.text
    data = respuesta.json()
    assert data["estudiante_id"] == contexto.estudiante.id
    assert data["periodo_id"] == contexto.periodo.id
    assert data["cafeteria_id"] == contexto.cafeteria.id
    assert data["estatus"] == "activa"
    assert db.get(modelos.ListaEspera, entrada.id).estatus == modelos.EstatusLista.promovido

    auditoria = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.accion == "promocion_lista_espera",
            modelos.Auditoria.entidad == "becas",
        )
        .one()
    )
    assert auditoria.detalle["entrada_id"] == entrada.id

    repetida = client.post(
        f"/api/lista-espera/{entrada.id}/promover",
        json={"cafeteria_id": contexto.cafeteria.id},
        headers=headers,
    )
    assert repetida.status_code == 409


def test_promover_lista_espera_rechaza_alumno_inexistente(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    entrada = modelos.ListaEspera(
        periodo_id=contexto.periodo.id,
        nombres="Inexistente",
        apellidos="Alumno",
        matricula=f"M{uuid4().hex[:8]}",
        posicion=1,
    )
    db.add(entrada)
    db.commit()

    respuesta = client.post(
        f"/api/lista-espera/{entrada.id}/promover",
        json={"cafeteria_id": contexto.cafeteria.id},
        headers=headers,
    )

    assert respuesta.status_code == 409
    assert "alumno" in str(respuesta.json()["detail"]).lower()
    assert db.get(modelos.ListaEspera, entrada.id).estatus == modelos.EstatusLista.esperando


def test_promover_lista_espera_rechaza_alumno_inactivo(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    contexto.estudiante.activo = False
    entrada = modelos.ListaEspera(
        periodo_id=contexto.periodo.id,
        nombres="Inactivo",
        apellidos="Alumno",
        matricula=contexto.estudiante.matricula,
        posicion=1,
    )
    db.add(entrada)
    db.commit()

    respuesta = client.post(
        f"/api/lista-espera/{entrada.id}/promover",
        json={"cafeteria_id": contexto.cafeteria.id},
        headers=headers,
    )

    assert respuesta.status_code == 409
    assert "inactivo" in str(respuesta.json()["detail"]).lower()
    assert db.get(modelos.ListaEspera, entrada.id).estatus == modelos.EstatusLista.esperando


def test_promover_lista_espera_rechaza_cupo_lleno(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    ocupante = _nuevo_estudiante(db)
    db.add(
        modelos.Beca(
            estudiante_id=ocupante.id,
            periodo_id=contexto.periodo.id,
            cafeteria_id=contexto.cafeteria.id,
        )
    )
    entrada = modelos.ListaEspera(
        periodo_id=contexto.periodo.id,
        nombres="Sin cupo",
        apellidos="Alumno",
        matricula=contexto.estudiante.matricula,
        posicion=1,
    )
    db.add(entrada)
    db.commit()

    respuesta = client.post(
        f"/api/lista-espera/{entrada.id}/promover",
        json={"cafeteria_id": contexto.cafeteria.id},
        headers=headers,
    )

    assert respuesta.status_code == 409
    assert "cupo" in str(respuesta.json()["detail"]).lower()
    assert db.get(modelos.ListaEspera, entrada.id).estatus == modelos.EstatusLista.esperando
    assert (
        db.query(modelos.Beca)
        .filter(modelos.Beca.estudiante_id == contexto.estudiante.id)
        .count()
        == 0
    )


def test_promover_lista_espera_rechaza_cafeteria_sin_relacion(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    sufijo = uuid4().hex[:8]
    cafeteria = modelos.Cafeteria(nombre=f"Cafetería sin relación {sufijo}")
    entrada = modelos.ListaEspera(
        periodo_id=contexto.periodo.id,
        nombres="Sin relacion",
        apellidos="Alumno",
        matricula=contexto.estudiante.matricula,
        posicion=1,
    )
    db.add_all([cafeteria, entrada])
    db.commit()

    respuesta = client.post(
        f"/api/lista-espera/{entrada.id}/promover",
        json={"cafeteria_id": cafeteria.id},
        headers=headers,
    )

    assert respuesta.status_code == 404
    assert "configurada" in str(respuesta.json()["detail"]).lower()
    assert db.get(modelos.ListaEspera, entrada.id).estatus == modelos.EstatusLista.esperando


def test_cafeteria_no_puede_usar_rutas_administrativas(
    client, db, usuario_cafeteria, contexto
):
    usuario, _ = usuario_cafeteria
    headers = _headers(client, usuario.username)
    beca = modelos.Beca(
        estudiante_id=contexto.estudiante.id,
        periodo_id=contexto.periodo.id,
        cafeteria_id=contexto.cafeteria.id,
    )
    entrada = modelos.ListaEspera(
        periodo_id=contexto.periodo.id,
        nombres="Permisos",
        apellidos="Alumno",
        matricula=contexto.estudiante.matricula,
        posicion=1,
    )
    db.add_all([beca, entrada])
    db.commit()

    cancelar = client.post(
        f"/api/becas/{beca.id}/cancelar",
        json={"motivo": "Sin permiso"},
        headers=headers,
    )
    promover = client.post(
        f"/api/lista-espera/{entrada.id}/promover",
        json={"cafeteria_id": contexto.cafeteria.id},
        headers=headers,
    )
    reasignar = client.post(
        f"/api/estudiantes/{contexto.estudiante.id}/beca",
        json={"periodo_id": contexto.periodo.id, "cafeteria_id": contexto.cafeteria.id},
        headers=headers,
    )

    assert cancelar.status_code == 403
    assert promover.status_code == 403
    assert reasignar.status_code == 403


def test_listar_becas_filtra_por_estudiante(client, db, superadmin, contexto):
    headers = _headers(client, superadmin.username)
    otra = _nuevo_estudiante(db)
    creada = client.post(
        "/api/becas", json=_cuerpo(contexto, contexto.estudiante.id), headers=headers
    )
    assert creada.status_code == 201, creada.text
    db.add(
        modelos.Beca(
            estudiante_id=otra.id,
            periodo_id=contexto.periodo.id,
            cafeteria_id=contexto.cafeteria.id,
            estatus=modelos.EstatusBeca.cancelada,
        )
    )
    db.flush()

    respuesta = client.get(
        "/api/becas",
        params={"estudiante_id": contexto.estudiante.id},
        headers=headers,
    )

    assert respuesta.status_code == 200, respuesta.text
    assert [item["id"] for item in respuesta.json()] == [creada.json()["id"]]
