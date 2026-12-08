from collections.abc import Callable

from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError

from app.config import settings

engine = create_engine(settings.university_database_url, pool_pre_ping=True)

class UniversidadNoDisponible(RuntimeError):
    """El snapshot universitario no está disponible o no tiene la migración RFID."""


_ALUMNOS = """
SELECT a.matricula, COALESCE(a.nombres, '') AS nombres, a.licenciatura_codigo,
       a.tipo_persona, a.rfid, l.nombre AS carrera_nombre
FROM uni_alumnos a
LEFT JOIN uni_licenciaturas l ON l.codigo = a.licenciatura_codigo
WHERE a.tipo_persona NOT IN ('T1', 'trabajador')
"""


def _ejecutar[T](consulta: Callable[[], T]) -> T:
    try:
        return consulta()
    except SQLAlchemyError as exc:
        raise UniversidadNoDisponible("Padrón universitario no disponible") from exc


def _completar_licenciatura(fila: dict) -> dict:
    if fila.get("carrera_nombre") is None and fila.get("licenciatura_codigo"):
        fila["carrera_nombre"] = obtener_nombre_licenciatura(fila["licenciatura_codigo"])
    return fila


def buscar_alumno(matricula: str) -> dict | None:
    consulta = f"{_ALUMNOS} AND (a.matricula = :matricula OR a.matricula LIKE :aprox)"

    def ejecutar() -> dict | None:
        with engine.connect() as conn:
            fila = conn.execute(
                text(consulta + " ORDER BY (a.matricula = :matricula) DESC LIMIT 1"),
                {"matricula": matricula, "aprox": f"%{matricula}%"},
            ).mappings().first()
        return _completar_licenciatura(dict(fila)) if fila else None

    return _ejecutar(ejecutar)


def buscar_alumno_exacto(matricula: str) -> dict | None:
    consulta = f"{_ALUMNOS} AND a.matricula = :matricula LIMIT 1"

    def ejecutar() -> dict | None:
        with engine.connect() as conn:
            fila = conn.execute(text(consulta), {"matricula": matricula}).mappings().first()
        return _completar_licenciatura(dict(fila)) if fila else None

    return _ejecutar(ejecutar)


def listar_alumnos(
    matricula: str | None = None,
    nombres: str | None = None,
    licenciatura_codigo: str | None = None,
    periodo_codigo: str | None = None,
    rfid: str | None = None,
    limite: int = 50,
    offset: int = 0,
) -> list[dict]:
    consulta = _ALUMNOS
    parametros: dict[str, object] = {"limite": limite, "offset": offset}

    if matricula:
        consulta += " AND a.matricula LIKE :matricula"
        parametros["matricula"] = f"%{matricula}%"
    if nombres:
        consulta += " AND a.nombres ILIKE :nombres"
        parametros["nombres"] = f"%{nombres}%"
    if licenciatura_codigo:
        consulta += " AND a.licenciatura_codigo = :licenciatura_codigo"
        parametros["licenciatura_codigo"] = licenciatura_codigo
    if periodo_codigo:
        consulta += """ AND EXISTS (
            SELECT 1 FROM uni_grupos_periodo g
            WHERE g.matricula = a.matricula AND g.periodo_codigo = :periodo_codigo
        )"""
        parametros["periodo_codigo"] = periodo_codigo
    if rfid:
        consulta += " AND a.rfid = :rfid"
        parametros["rfid"] = rfid

    consulta += " ORDER BY a.matricula LIMIT :limite OFFSET :offset"

    def ejecutar() -> list[dict]:
        with engine.connect() as conn:
            filas = conn.execute(text(consulta), parametros).mappings().all()
        return [_completar_licenciatura(dict(fila)) for fila in filas]

    return _ejecutar(ejecutar)


def obtener_nombre_licenciatura(codigo: str) -> str | None:
    def ejecutar() -> str | None:
        with engine.connect() as conn:
            fila = conn.execute(
                text("SELECT nombre FROM uni_licenciaturas WHERE codigo = :codigo"),
                {"codigo": codigo},
            ).mappings().first()
        return fila["nombre"] if fila else None

    return _ejecutar(ejecutar)


def listar_periodos() -> list[dict]:
    def ejecutar() -> list[dict]:
        with engine.connect() as conn:
            filas = conn.execute(
                text(
                    """
                    SELECT codigo, fecha_inicio, fecha_fin, tipo, actual,
                           fecha_inicio_parcial1, fecha_fin_parcial1,
                           fecha_inicio_parcial2, fecha_fin_parcial2,
                           fecha_inicio_parcial3, fecha_fin_parcial3
                    FROM uni_periodos
                    ORDER BY fecha_inicio DESC
                    """
                )
            ).mappings().all()
        return [dict(fila) for fila in filas]

    return _ejecutar(ejecutar)
