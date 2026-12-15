from datetime import date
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


def test_reporte_pdf_con_datos(client, db, superadmin):
    sufijo = uuid4().hex[:8]
    periodo = modelos.Periodo(
        nombre=f"Periodo reporte {sufijo}",
        fecha_inicio=date(2026, 1, 1),
        fecha_fin=date(2026, 12, 31),
    )
    cafeteria = modelos.Cafeteria(nombre=f"Cafeteria reporte {sufijo}")
    estudiante = modelos.Estudiante(matricula=f"R{sufijo}", nombres="Reporte", apellidos="Prueba")
    tipo = (
        db.query(modelos.TipoServicio)
        .filter(modelos.TipoServicio.nombre == modelos.NombreServicio.comida)
        .first()
    )
    if tipo is None:
        tipo = modelos.TipoServicio(
            nombre=modelos.NombreServicio.comida,
            hora_inicio="13:00",
            hora_fin="15:30",
        )
        db.add(tipo)
    db.add_all([periodo, cafeteria, estudiante])
    db.flush()
    beca = modelos.Beca(
        estudiante_id=estudiante.id,
        periodo_id=periodo.id,
        cafeteria_id=cafeteria.id,
    )
    db.add(beca)
    db.flush()
    db.add(
        modelos.Asistencia(
            beca_id=beca.id,
            cafeteria_id=cafeteria.id,
            tipo_servicio_id=tipo.id,
            fecha=date(2026, 12, 7),
            metodo_identificacion=modelos.MetodoIdentificacion.credencial,
            origen=modelos.OrigenAsistencia.normal,
        )
    )
    db.add(
        modelos.Falta(
            beca_id=beca.id,
            tipo_servicio_id=tipo.id,
            fecha=date(2026, 12, 8),
        )
    )
    db.flush()

    respuesta = client.get(
        f"/api/reportes/periodos/{periodo.id}/pdf",
        params={"cafeteria_id": cafeteria.id},
        headers=_headers(client, superadmin.username),
    )

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.headers["content-type"] == "application/pdf"
    assert respuesta.content.startswith(b"%PDF")


def test_reporte_pdf_periodo_inexistente(client, superadmin):
    respuesta = client.get(
        "/api/reportes/periodos/999999/pdf",
        headers=_headers(client, superadmin.username),
    )
    assert respuesta.status_code == 404
