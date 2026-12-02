from datetime import date, timedelta
from uuid import uuid4

from app import modelos
from app import seed as seed_modulo


def test_seed_crea_periodo_y_cupos_de_prueba(db, monkeypatch):
    nombre_periodo = f"Periodo seed {uuid4().hex[:8]}"
    monkeypatch.setattr(seed_modulo, "validar_credenciales", lambda: None)
    monkeypatch.setattr(seed_modulo, "PERIODO_PRUEBA", nombre_periodo)
    monkeypatch.setattr(seed_modulo.settings, "superadmin_username", "seed-test")
    monkeypatch.setattr(seed_modulo.settings, "superadmin_password", "clave-test")
    monkeypatch.setattr(seed_modulo.settings, "superadmin_nombre", "Seed Test")

    seed_modulo.seed(db)

    periodo = (
        db.query(modelos.Periodo)
        .filter(modelos.Periodo.nombre == nombre_periodo)
        .one()
    )
    assert periodo.activo is True
    assert periodo.fecha_inicio == date.today()
    assert periodo.fecha_fin == date.today() + timedelta(days=120)
    assert periodo.max_faltas == 6
    assert periodo.umbral_alerta == 5

    cupos = {
        fila.nombre: relacion.cupo
        for fila, relacion in (
            db.query(modelos.Cafeteria, modelos.PeriodoCafeteria)
            .join(
                modelos.PeriodoCafeteria,
                modelos.PeriodoCafeteria.cafeteria_id == modelos.Cafeteria.id,
            )
            .filter(modelos.PeriodoCafeteria.periodo_id == periodo.id)
            .all()
        )
    }
    assert cupos == {"Cafeteria 1": 100, "Cafeteria 2": 200}


def test_seed_no_reemplaza_cupos_existentes(db, monkeypatch):
    nombre_periodo = f"Periodo seed {uuid4().hex[:8]}"
    monkeypatch.setattr(seed_modulo, "validar_credenciales", lambda: None)
    monkeypatch.setattr(seed_modulo, "PERIODO_PRUEBA", nombre_periodo)
    monkeypatch.setattr(seed_modulo.settings, "superadmin_username", "seed-test-2")
    monkeypatch.setattr(seed_modulo.settings, "superadmin_password", "clave-test")
    monkeypatch.setattr(seed_modulo.settings, "superadmin_nombre", "Seed Test 2")

    seed_modulo.seed(db)
    periodo = (
        db.query(modelos.Periodo)
        .filter(modelos.Periodo.nombre == nombre_periodo)
        .one()
    )
    relacion = (
        db.query(modelos.PeriodoCafeteria)
        .join(modelos.Cafeteria)
        .filter(
            modelos.PeriodoCafeteria.periodo_id == periodo.id,
            modelos.Cafeteria.nombre == "Cafeteria 1",
        )
        .one()
    )
    relacion.cupo = 1
    db.flush()

    seed_modulo.seed(db)

    assert (
        db.query(modelos.Periodo)
        .filter(modelos.Periodo.nombre == nombre_periodo)
        .count()
        == 1
    )
    db.refresh(relacion)
    assert relacion.cupo == 1
