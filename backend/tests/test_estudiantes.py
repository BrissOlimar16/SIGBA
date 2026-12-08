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


def _unicos():
    return f"M{uuid4().hex[:8]}", f"{uuid4().int % 10**10:010d}"


def test_alta_estudiante_crea_credencial_ficha(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, codigo_lector = _unicos()
    respuesta = client.post(
        "/api/estudiantes",
        headers=headers,
        json={
            "matricula": matricula,
            "nombres": "Ana",
            "apellidos": "Pérez",
            "carrera_codigo": "LGE",
            "codigo_lector": codigo_lector,
        },
    )
    assert respuesta.status_code == 201, respuesta.text
    estudiante_id = respuesta.json()["id"]

    credencial = (
        db.query(modelos.Credencial)
        .filter(modelos.Credencial.estudiante_id == estudiante_id)
        .one()
    )
    assert credencial.codigo_lector == codigo_lector
    assert credencial.tipo == modelos.TipoCredencial.ficha
    assert credencial.activa is True


def test_cambio_de_credencial_conserva_historial(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, codigo_inicial = _unicos()
    _, codigo_final = _unicos()
    alta = client.post(
        "/api/estudiantes",
        headers=headers,
        json={
            "matricula": matricula,
            "nombres": "Luis",
            "codigo_lector": codigo_inicial,
        },
    )
    assert alta.status_code == 201, alta.text
    estudiante_id = alta.json()["id"]

    cambio = client.post(
        f"/api/estudiantes/{estudiante_id}/credenciales",
        headers=headers,
        json={"codigo_lector": codigo_final, "tipo": "credencial"},
    )
    assert cambio.status_code == 200, cambio.text
    assert cambio.json()["codigo_lector"] == codigo_final

    credenciales = (
        db.query(modelos.Credencial)
        .filter(modelos.Credencial.estudiante_id == estudiante_id)
        .order_by(modelos.Credencial.id)
        .all()
    )
    assert [c.activa for c in credenciales] == [False, True]
    assert credenciales[1].tipo == modelos.TipoCredencial.credencial


def _crear_estudiante(client, headers, matricula, codigo_lector):
    respuesta = client.post(
        "/api/estudiantes",
        headers=headers,
        json={
            "matricula": matricula,
            "nombres": "Ana",
            "apellidos": "Pérez",
            "codigo_lector": codigo_lector,
        },
    )
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


def test_obtener_estudiante_por_id(client, superadmin):
    headers = _headers(client, superadmin.username)
    matricula, codigo_lector = _unicos()
    estudiante_id = _crear_estudiante(client, headers, matricula, codigo_lector)

    respuesta = client.get(f"/api/estudiantes/{estudiante_id}", headers=headers)
    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["matricula"] == matricula

    ausente = client.get("/api/estudiantes/999999", headers=headers)
    assert ausente.status_code == 404


def test_baja_y_reactivacion_auditan(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, codigo_lector = _unicos()
    estudiante_id = _crear_estudiante(client, headers, matricula, codigo_lector)

    baja = client.post(
        f"/api/estudiantes/{estudiante_id}/baja",
        headers=headers,
        json={"motivo": "Baja definitiva"},
    )
    assert baja.status_code == 200, baja.text
    assert baja.json()["activo"] is False

    reactivacion = client.post(
        f"/api/estudiantes/{estudiante_id}/reactivar",
        headers=headers,
    )
    assert reactivacion.status_code == 200, reactivacion.text
    assert reactivacion.json()["activo"] is True

    auditorias = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.entidad == "estudiantes",
            modelos.Auditoria.entidad_id == estudiante_id,
        )
        .order_by(modelos.Auditoria.id)
        .all()
    )
    assert [a.accion for a in auditorias] == ["alta", "baja", "reactivacion"]
    assert auditorias[1].detalle["motivo"] == "Baja definitiva"


def test_alta_rechaza_matricula_duplicada(client, superadmin):
    headers = _headers(client, superadmin.username)
    matricula, codigo_lector = _unicos()
    _, otro_codigo = _unicos()
    _crear_estudiante(client, headers, matricula, codigo_lector)

    duplicado = client.post(
        "/api/estudiantes",
        headers=headers,
        json={
            "matricula": matricula,
            "nombres": "Luis",
            "codigo_lector": otro_codigo,
        },
    )
    assert duplicado.status_code == 409


def test_alta_rechaza_codigo_lector_duplicado(client, superadmin):
    headers = _headers(client, superadmin.username)
    matricula, codigo_lector = _unicos()
    otra_matricula, _ = _unicos()
    _crear_estudiante(client, headers, matricula, codigo_lector)

    duplicado = client.post(
        "/api/estudiantes",
        headers=headers,
        json={
            "matricula": otra_matricula,
            "nombres": "Luis",
            "codigo_lector": codigo_lector,
        },
    )
    assert duplicado.status_code == 409


def test_listado_filtra_por_matricula_codigo_y_estado(client, superadmin):
    headers = _headers(client, superadmin.username)
    matricula1, codigo1 = _unicos()
    matricula2, codigo2 = _unicos()
    _crear_estudiante(client, headers, matricula1, codigo1)
    baja_id = _crear_estudiante(client, headers, matricula2, codigo2)
    baja = client.post(
        f"/api/estudiantes/{baja_id}/baja",
        headers=headers,
        json={"motivo": "Prueba de filtro"},
    )
    assert baja.status_code == 200, baja.text

    por_matricula = client.get(
        "/api/estudiantes",
        params={"matricula": matricula2},
        headers=headers,
    )
    assert [e["matricula"] for e in por_matricula.json()] == [matricula2]

    por_codigo = client.get(
        "/api/estudiantes",
        params={"codigo_lector": codigo1},
        headers=headers,
    )
    assert [e["matricula"] for e in por_codigo.json()] == [matricula1]

    inactivos = client.get(
        "/api/estudiantes",
        params={"activo": False},
        headers=headers,
    )
    matriculas = [e["matricula"] for e in inactivos.json()]
    assert matricula2 in matriculas
    assert matricula1 not in matriculas

# ---------- Registro con RFID / padrón universitario ----------

from datetime import date, timedelta
from types import SimpleNamespace

import pytest

from app.estudiantes import rutas as estudiantes_rutas
from app.repositorio_universidad import UniversidadNoDisponible


@pytest.fixture()
def contexto_registro(db):
    sufijo = uuid4().hex[:8]
    cafeteria = modelos.Cafeteria(nombre=f"Cafetería registro {sufijo}")
    periodo = modelos.Periodo(
        nombre=f"Periodo registro {sufijo}",
        fecha_inicio=date.today() - timedelta(days=1),
        fecha_fin=date.today() + timedelta(days=30),
        activo=True,
    )
    db.add_all([cafeteria, periodo])
    db.flush()
    relacion = modelos.PeriodoCafeteria(
        periodo_id=periodo.id,
        cafeteria_id=cafeteria.id,
        cupo=10,
    )
    db.add(relacion)
    db.flush()
    return SimpleNamespace(cafeteria=cafeteria, periodo=periodo, relacion=relacion)


def _cuerpo_registro(contexto, matricula, codigo=None, **extra):
    datos = {
        "matricula": matricula,
        "nombres": "Registro",
        "apellidos": "Manual",
        "periodo_id": contexto.periodo.id,
        "cafeteria_id": contexto.cafeteria.id,
        "verificado_externo": False,
    }
    if codigo is not None:
        datos["codigo_lector"] = codigo
    datos.update(extra)
    return datos


def _externo(matricula, codigo):
    return {
        "matricula": matricula,
        "nombres": "Alumno Padrón",
        "licenciatura_codigo": "MSP09",
        "tipo_persona": "alumno",
        "rfid": codigo,
        "carrera_nombre": "Maestría en Salud Pública",
    }


def test_registro_manual_crea_credencial_y_beca(client, superadmin, db, contexto_registro):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()

    respuesta = client.post(
        "/api/estudiantes/registro",
        headers=headers,
        json=_cuerpo_registro(contexto_registro, matricula, codigo),
    )

    assert respuesta.status_code == 201, respuesta.text
    data = respuesta.json()
    assert data["estudiante"]["matricula"] == matricula
    assert data["estudiante"]["origen"] == "manual"
    assert data["estudiante"]["verificado_externo"] is False
    assert data["beca"] is not None
    assert data["beca"]["estatus"] == "activa"
    assert data["lista_espera_id"] is None

    credencial = (
        db.query(modelos.Credencial)
        .filter(modelos.Credencial.estudiante_id == data["estudiante"]["id"])
        .one()
    )
    assert credencial.codigo_lector == codigo
    assert credencial.tipo == modelos.TipoCredencial.credencial
    assert credencial.activa is True


def test_registro_externo_verificado_usa_padron(
    client, superadmin, db, contexto_registro, monkeypatch
):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    monkeypatch.setattr(
        estudiantes_rutas.universidad,
        "listar_alumnos",
        lambda **kwargs: [_externo(matricula, codigo)],
    )

    respuesta = client.post(
        "/api/estudiantes/registro",
        headers=headers,
        json=_cuerpo_registro(
            contexto_registro,
            matricula,
            codigo,
            verificado_externo=True,
        ),
    )

    assert respuesta.status_code == 201, respuesta.text
    data = respuesta.json()
    assert data["estudiante"]["nombres"] == "Alumno Padrón"
    assert data["estudiante"]["verificado_externo"] is True
    assert data["estudiante"]["origen"] == "externo"
    auditoria = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.entidad == "estudiantes",
            modelos.Auditoria.entidad_id == data["estudiante"]["id"],
            modelos.Auditoria.accion == "registro_rfid",
        )
        .one()
    )
    assert auditoria.detalle["verificado_externo"] is True


def test_registro_externo_rfid_de_otra_matricula_no_sobrescribe(
    client, superadmin, db, contexto_registro, monkeypatch
):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    otra_matricula, _ = _unicos()
    monkeypatch.setattr(
        estudiantes_rutas.universidad,
        "listar_alumnos",
        lambda **kwargs: [_externo(otra_matricula, codigo)],
    )

    respuesta = client.post(
        "/api/estudiantes/registro",
        headers=headers,
        json=_cuerpo_registro(
            contexto_registro,
            matricula,
            codigo,
            verificado_externo=True,
        ),
    )

    assert respuesta.status_code == 409
    detalle = respuesta.json()["detail"]
    assert detalle["matricula_padron"] == otra_matricula
    assert (
        db.query(modelos.Estudiante)
        .filter(modelos.Estudiante.matricula == matricula)
        .first()
        is None
    )


def test_registro_rfid_duplicado_reporta_matricula_conflictiva(
    client, superadmin, db, contexto_registro
):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    existente = _crear_estudiante(client, headers, matricula, codigo)
    otra_matricula, _ = _unicos()

    respuesta = client.post(
        "/api/estudiantes/registro",
        headers=headers,
        json=_cuerpo_registro(contexto_registro, otra_matricula, codigo),
    )

    assert respuesta.status_code == 409
    detalle = respuesta.json()["detail"]
    assert detalle["matricula"] == matricula
    assert detalle["codigo_lector"] == codigo
    assert db.get(modelos.Estudiante, existente).codigo_lector == codigo


def test_registro_cupo_lleno_crea_lista_espera(client, superadmin, db, contexto_registro):
    headers = _headers(client, superadmin.username)
    contexto_registro.relacion.cupo = 0
    db.flush()
    matricula, codigo = _unicos()

    respuesta = client.post(
        "/api/estudiantes/registro",
        headers=headers,
        json=_cuerpo_registro(contexto_registro, matricula, codigo),
    )

    assert respuesta.status_code == 201, respuesta.text
    data = respuesta.json()
    assert data["beca"] is None
    assert isinstance(data["lista_espera_id"], int)
    assert "lista de espera" in data["mensaje"].lower()
    assert db.get(modelos.Estudiante, data["estudiante"]["id"]) is not None


def test_registro_sin_padron_disponible_devuelve_503(
    client, superadmin, db, contexto_registro, monkeypatch
):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()

    def no_disponible(**kwargs):
        raise UniversidadNoDisponible("sin snapshot")

    monkeypatch.setattr(estudiantes_rutas.universidad, "listar_alumnos", no_disponible)
    respuesta = client.post(
        "/api/estudiantes/registro",
        headers=headers,
        json=_cuerpo_registro(
            contexto_registro,
            matricula,
            codigo,
            verificado_externo=True,
        ),
    )

    assert respuesta.status_code == 503


def test_baja_desactiva_credencial_y_limpia_codigo(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    estudiante_id = _crear_estudiante(client, headers, matricula, codigo)

    baja = client.post(
        f"/api/estudiantes/{estudiante_id}/baja",
        headers=headers,
        json={"motivo": "Baja con credencial"},
    )

    assert baja.status_code == 200, baja.text
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    credencial = (
        db.query(modelos.Credencial)
        .filter(modelos.Credencial.estudiante_id == estudiante_id)
        .one()
    )
    assert estudiante.activo is False
    assert estudiante.codigo_lector is None
    assert credencial.activa is False
    assert credencial.desactivada_en is not None


def test_importar_rechaza_t1(client, superadmin, monkeypatch):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    monkeypatch.setattr(
        estudiantes_rutas.universidad,
        "buscar_alumno_exacto",
        lambda valor: {**_externo(valor, codigo), "tipo_persona": "T1"},
    )

    respuesta = client.post(
        "/api/estudiantes/importar",
        headers=headers,
        params={"matricula": matricula},
    )

    assert respuesta.status_code == 400


def test_externos_devuelve_503_si_padron_no_disponible(client, superadmin, monkeypatch):
    headers = _headers(client, superadmin.username)

    def no_disponible(**kwargs):
        raise UniversidadNoDisponible("sin snapshot")

    monkeypatch.setattr(estudiantes_rutas.universidad, "listar_alumnos", no_disponible)
    respuesta = client.get("/api/estudiantes/externos", headers=headers)

    assert respuesta.status_code == 503


def test_tipos_servicio_expone_horas_para_terminal(client, superadmin):
    headers = _headers(client, superadmin.username)
    respuesta = client.get("/api/tipos-servicio", headers=headers)

    assert respuesta.status_code == 200, respuesta.text
    tipos = respuesta.json()
    assert len(tipos) >= 1
    for tipo in tipos:
        assert tipo["nombre"] in {"desayuno", "comida"}
        assert len(tipo["hora_inicio"]) == 5
        assert len(tipo["hora_fin"]) == 5


def test_registro_sin_codigo_no_afirma_credencial(client, superadmin, db, contexto_registro):
    headers = _headers(client, superadmin.username)
    matricula, _ = _unicos()

    respuesta = client.post(
        "/api/estudiantes/registro",
        headers=headers,
        json=_cuerpo_registro(contexto_registro, matricula),
    )

    assert respuesta.status_code == 201, respuesta.text
    mensaje = respuesta.json()["mensaje"].lower()
    assert "sin credencial" in mensaje
    assert "con credencial" not in mensaje
    estudiante_id = respuesta.json()["estudiante"]["id"]
    assert (
        db.query(modelos.Credencial)
        .filter(modelos.Credencial.estudiante_id == estudiante_id)
        .count()
        == 0
    )


def test_patch_no_permite_cambiar_matricula(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    otra_matricula, _ = _unicos()
    estudiante_id = _crear_estudiante(client, headers, matricula, codigo)

    respuesta = client.patch(
        f"/api/estudiantes/{estudiante_id}",
        headers=headers,
        json={"matricula": otra_matricula, "nombres": "Nombre actualizado"},
    )

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["matricula"] == matricula
    estudiante = db.get(modelos.Estudiante, estudiante_id)
    assert estudiante.matricula == matricula
    assert estudiante.nombres == "Nombre actualizado"


def test_baja_cancela_becas_ocupadas_y_libera_cupo(client, superadmin, db, contexto_registro):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    registro = client.post(
        "/api/estudiantes/registro",
        headers=headers,
        json=_cuerpo_registro(contexto_registro, matricula, codigo),
    )
    assert registro.status_code == 201, registro.text
    estudiante_id = registro.json()["estudiante"]["id"]
    beca_activa_id = registro.json()["beca"]["id"]

    sufijo = uuid4().hex[:8]
    otro_periodo = modelos.Periodo(
        nombre=f"Periodo baja {sufijo}",
        fecha_inicio=date.today() - timedelta(days=1),
        fecha_fin=date.today() + timedelta(days=30),
    )
    otra_cafeteria = modelos.Cafeteria(nombre=f"Cafetería baja {sufijo}")
    db.add_all([otro_periodo, otra_cafeteria])
    db.flush()
    db.add(
        modelos.PeriodoCafeteria(
            periodo_id=otro_periodo.id,
            cafeteria_id=otra_cafeteria.id,
            cupo=1,
        )
    )
    beca_pendiente = modelos.Beca(
        estudiante_id=estudiante_id,
        periodo_id=otro_periodo.id,
        cafeteria_id=otra_cafeteria.id,
        estatus=modelos.EstatusBeca.pendiente_baja,
    )
    db.add(beca_pendiente)
    db.commit()

    baja = client.post(
        f"/api/estudiantes/{estudiante_id}/baja",
        headers=headers,
        json={"motivo": "Baja con becas"},
    )
    assert baja.status_code == 200, baja.text

    for beca_id in (beca_activa_id, beca_pendiente.id):
        beca = db.get(modelos.Beca, beca_id)
        assert beca.estatus == modelos.EstatusBeca.cancelada
        assert beca.fecha_cancelacion is not None
        assert beca.motivo == "Baja con becas"

    estudiante = db.get(modelos.Estudiante, estudiante_id)
    assert estudiante.activo is False
    assert db.get(modelos.Estudiante, estudiante_id).matricula == matricula

    nueva_matricula, nuevo_codigo = _unicos()
    otro_estudiante_id = _crear_estudiante(client, headers, nueva_matricula, nuevo_codigo)
    nueva_beca = client.post(
        "/api/becas",
        headers=headers,
        json={
            "estudiante_id": otro_estudiante_id,
            "periodo_id": contexto_registro.periodo.id,
            "cafeteria_id": contexto_registro.cafeteria.id,
        },
    )
    assert nueva_beca.status_code == 201, nueva_beca.text


def test_reactivacion_restaura_credencial_historica_valida(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    estudiante_id = _crear_estudiante(client, headers, matricula, codigo)

    baja = client.post(
        f"/api/estudiantes/{estudiante_id}/baja",
        headers=headers,
        json={"motivo": "Baja temporal"},
    )
    assert baja.status_code == 200, baja.text
    historica = (
        db.query(modelos.Credencial)
        .filter(modelos.Credencial.estudiante_id == estudiante_id)
        .one()
    )
    assert historica.activa is False

    reactivacion = client.post(f"/api/estudiantes/{estudiante_id}/reactivar", headers=headers)
    assert reactivacion.status_code == 200, reactivacion.text
    assert reactivacion.json()["activo"] is True
    assert reactivacion.json()["codigo_lector"] == codigo

    activas = (
        db.query(modelos.Credencial)
        .filter(
            modelos.Credencial.estudiante_id == estudiante_id,
            modelos.Credencial.activa.is_(True),
        )
        .all()
    )
    assert [credencial.codigo_lector for credencial in activas] == [codigo]
    auditoria = (
        db.query(modelos.Auditoria)
        .filter(
            modelos.Auditoria.entidad == "estudiantes",
            modelos.Auditoria.entidad_id == estudiante_id,
            modelos.Auditoria.accion == "reactivacion",
        )
        .one()
    )
    assert auditoria.detalle["credencial_restaurada"] is True


def test_reactivacion_sin_credencial_no_falla(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, _ = _unicos()
    estudiante_id = _crear_estudiante(client, headers, matricula, None)

    baja = client.post(
        f"/api/estudiantes/{estudiante_id}/baja",
        headers=headers,
        json={"motivo": "Baja sin credencial"},
    )
    assert baja.status_code == 200, baja.text

    reactivacion = client.post(f"/api/estudiantes/{estudiante_id}/reactivar", headers=headers)
    assert reactivacion.status_code == 200, reactivacion.text
    assert reactivacion.json()["activo"] is True
    assert reactivacion.json()["codigo_lector"] is None
    assert (
        db.query(modelos.Credencial)
        .filter(modelos.Credencial.estudiante_id == estudiante_id)
        .count()
        == 0
    )


def test_reactivacion_no_restaura_credencial_en_uso_por_otro(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    estudiante_id = _crear_estudiante(client, headers, matricula, codigo)

    baja = client.post(
        f"/api/estudiantes/{estudiante_id}/baja",
        headers=headers,
        json={"motivo": "Baja compartida"},
    )
    assert baja.status_code == 200, baja.text

    otra_matricula, _ = _unicos()
    otro_id = _crear_estudiante(client, headers, otra_matricula, codigo)
    assert db.get(modelos.Estudiante, otro_id).codigo_lector == codigo

    reactivacion = client.post(f"/api/estudiantes/{estudiante_id}/reactivar", headers=headers)
    assert reactivacion.status_code == 200, reactivacion.text
    assert reactivacion.json()["codigo_lector"] is None
    assert (
        db.query(modelos.Credencial)
        .filter(
            modelos.Credencial.estudiante_id == estudiante_id,
            modelos.Credencial.activa.is_(True),
        )
        .count()
        == 0
    )


def test_registrar_credencial_a_inactivo_devuelve_409(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    estudiante_id = _crear_estudiante(client, headers, matricula, codigo)
    baja = client.post(
        f"/api/estudiantes/{estudiante_id}/baja",
        headers=headers,
        json={"motivo": "Baja definitiva"},
    )
    assert baja.status_code == 200, baja.text

    _, nuevo_codigo = _unicos()
    respuesta = client.post(
        f"/api/estudiantes/{estudiante_id}/credenciales",
        headers=headers,
        json={"codigo_lector": nuevo_codigo, "tipo": "credencial"},
    )

    assert respuesta.status_code == 409
    assert "inactivo" in str(respuesta.json()["detail"]).lower()


def test_registro_matricula_duplicada_devuelve_409(client, superadmin, contexto_registro):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    primera = client.post(
        "/api/estudiantes/registro",
        headers=headers,
        json=_cuerpo_registro(contexto_registro, matricula, codigo),
    )
    assert primera.status_code == 201, primera.text

    _, otro_codigo = _unicos()
    duplicada = client.post(
        "/api/estudiantes/registro",
        headers=headers,
        json=_cuerpo_registro(contexto_registro, matricula, otro_codigo),
    )

    assert duplicada.status_code == 409
    assert "matrícula ya registrada" in str(duplicada.json()["detail"]).lower()


def test_registro_rfid_duplicado_integridad_devuelve_409(
    client, superadmin, db, contexto_registro, monkeypatch
):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    primera = client.post(
        "/api/estudiantes/registro",
        headers=headers,
        json=_cuerpo_registro(contexto_registro, matricula, codigo),
    )
    assert primera.status_code == 201, primera.text

    monkeypatch.setattr(estudiantes_rutas, "_validar_codigo_lector", lambda *args, **kwargs: None)
    otra_matricula, _ = _unicos()
    duplicada = client.post(
        "/api/estudiantes/registro",
        headers=headers,
        json=_cuerpo_registro(contexto_registro, otra_matricula, codigo),
    )

    assert duplicada.status_code == 409
    assert "rfid" in str(duplicada.json()["detail"]).lower()
    assert (
        db.query(modelos.Estudiante)
        .filter(modelos.Estudiante.matricula == otra_matricula)
        .first()
        is None
    )


def test_registrar_credencial_duplicada_integridad_devuelve_409(client, superadmin, db):
    headers = _headers(client, superadmin.username)
    matricula, codigo = _unicos()
    estudiante_id = _crear_estudiante(client, headers, matricula, codigo)
    baja = client.post(
        f"/api/estudiantes/{estudiante_id}/baja",
        headers=headers,
        json={"motivo": "Baja con credencial activa residual"},
    )
    assert baja.status_code == 200, baja.text

    db.add(
        modelos.Credencial(
            estudiante_id=estudiante_id,
            codigo_lector=codigo,
            tipo=modelos.TipoCredencial.credencial,
            activa=True,
        )
    )
    db.commit()

    otra_matricula, _ = _unicos()
    otro_id = _crear_estudiante(client, headers, otra_matricula, None)
    respuesta = client.post(
        f"/api/estudiantes/{otro_id}/credenciales",
        headers=headers,
        json={"codigo_lector": codigo, "tipo": "credencial"},
    )

    assert respuesta.status_code == 409
    assert "rfid" in str(respuesta.json()["detail"]).lower()
