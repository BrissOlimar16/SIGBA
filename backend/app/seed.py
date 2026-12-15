from datetime import date, time, timedelta

from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal
from app.modelos import (
    Cafeteria,
    HorarioCafeteria,
    NombreServicio,
    Periodo,
    PeriodoCafeteria,
    Rol,
    TipoServicio,
    Usuario,
)
from app.seguridad import hash_password

CAFETERIAS = ("Cafeteria 1", "Cafeteria 2")
HORARIOS = {
    NombreServicio.desayuno: (time(7, 30), time(12, 0)),
    NombreServicio.comida: (time(13, 0), time(15, 30)),
}
PERIODO_PRUEBA = "Periodo prueba"
CUPOS_PRUEBA = {"Cafeteria 1": 100, "Cafeteria 2": 200}
DURACION_PRUEBA_DIAS = 120


def validar_credenciales() -> None:
    valores = {
        "SUPERADMIN_USERNAME": settings.superadmin_username,
        "SUPERADMIN_PASSWORD": settings.superadmin_password,
        "SUPERADMIN_NOMBRE": settings.superadmin_nombre,
    }
    for nombre, valor in valores.items():
        if not valor or valor.startswith("CAMBIA"):
            raise RuntimeError(f"{nombre} debe configurarse con un valor real antes de ejecutar seed")


def seed(db: Session | None = None) -> None:
    validar_credenciales()
    sesion_propia = db is None
    sesion = db or SessionLocal()
    try:
        for nombre in CAFETERIAS:
            cafeteria = sesion.query(Cafeteria).filter(Cafeteria.nombre == nombre).first()
            if cafeteria is None:
                sesion.add(Cafeteria(nombre=nombre))

        sesion.flush()
        periodo = sesion.query(Periodo).filter(Periodo.nombre == PERIODO_PRUEBA).first()
        if periodo is None:
            periodo = Periodo(
                nombre=PERIODO_PRUEBA,
                fecha_inicio=date.today(),
                fecha_fin=date.today() + timedelta(days=DURACION_PRUEBA_DIAS),
                max_faltas=6,
                umbral_alerta=5,
                activo=True,
            )
            sesion.add(periodo)
            sesion.flush()

        for nombre, cupo in CUPOS_PRUEBA.items():
            cafeteria = sesion.query(Cafeteria).filter(Cafeteria.nombre == nombre).first()
            if cafeteria is None:
                continue
            relacion = (
                sesion.query(PeriodoCafeteria)
                .filter(
                    PeriodoCafeteria.periodo_id == periodo.id,
                    PeriodoCafeteria.cafeteria_id == cafeteria.id,
                )
                .first()
            )
            if relacion is None:
                sesion.add(
                    PeriodoCafeteria(periodo_id=periodo.id, cafeteria_id=cafeteria.id, cupo=cupo)
                )

        for nombre, (inicio, fin) in HORARIOS.items():
            tipo = sesion.query(TipoServicio).filter(TipoServicio.nombre == nombre).first()
            if tipo is None:
                sesion.add(TipoServicio(nombre=nombre, hora_inicio=inicio, hora_fin=fin))
            else:
                tipo.hora_inicio = inicio
                tipo.hora_fin = fin

        sesion.flush()
        for cafeteria in sesion.query(Cafeteria).filter(Cafeteria.nombre.in_(CAFETERIAS)).all():
            for nombre, (inicio, fin) in HORARIOS.items():
                tipo = (
                    sesion.query(TipoServicio)
                    .filter(TipoServicio.nombre == nombre)
                    .first()
                )
                if tipo is None:
                    continue
                horario = sesion.get(HorarioCafeteria, (cafeteria.id, tipo.id))
                if horario is None:
                    sesion.add(
                        HorarioCafeteria(
                            cafeteria_id=cafeteria.id,
                            tipo_servicio_id=tipo.id,
                            hora_inicio=inicio,
                            hora_fin=fin,
                        )
                    )
                else:
                    horario.hora_inicio = inicio
                    horario.hora_fin = fin

        superadmin = (
            sesion.query(Usuario)
            .filter(Usuario.username == settings.superadmin_username)
            .first()
        )
        if superadmin is None:
            superadmin = Usuario(username=settings.superadmin_username)
            sesion.add(superadmin)
        superadmin.password_hash = hash_password(settings.superadmin_password)
        superadmin.nombre = settings.superadmin_nombre
        superadmin.rol = Rol.superadmin
        superadmin.activo = True

        sesion.flush()
        if sesion_propia:
            sesion.commit()
    except Exception:
        if sesion_propia:
            sesion.rollback()
        raise
    finally:
        if sesion_propia:
            sesion.close()


if __name__ == "__main__":
    seed()
