from __future__ import annotations

import csv
import hashlib
from datetime import date, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    create_engine,
    delete,
    func,
    or_,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, insert
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from app.config import settings


class BaseUniversidad(DeclarativeBase):
    pass


class UniLicenciatura(BaseUniversidad):
    __tablename__ = "uni_licenciaturas"

    codigo: Mapped[str] = mapped_column(String(20), primary_key=True)
    nombre: Mapped[str] = mapped_column(String(160), nullable=False)
    tipo_persona: Mapped[str] = mapped_column(
        String(20), nullable=False, default="alumno"
    )


class UniAlumno(BaseUniversidad):
    __tablename__ = "uni_alumnos"

    matricula: Mapped[str] = mapped_column(String(40), primary_key=True)
    nombres: Mapped[str | None] = mapped_column(String(200))
    licenciatura_codigo: Mapped[str | None] = mapped_column(
        ForeignKey("uni_licenciaturas.codigo")
    )
    tipo_persona: Mapped[str] = mapped_column(
        String(20), nullable=False, default="alumno"
    )
    rfid: Mapped[str | None] = mapped_column(String(10), index=True)


class UniPeriodo(BaseUniversidad):
    __tablename__ = "uni_periodos"

    codigo: Mapped[str] = mapped_column(String(20), primary_key=True)
    fecha_inicio: Mapped[date | None] = mapped_column(Date)
    fecha_fin: Mapped[date | None] = mapped_column(Date)
    tipo: Mapped[str | None] = mapped_column(String(5))
    actual: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    fecha_inicio_parcial1: Mapped[date | None] = mapped_column(Date)
    fecha_fin_parcial1: Mapped[date | None] = mapped_column(Date)
    fecha_inicio_parcial2: Mapped[date | None] = mapped_column(Date)
    fecha_fin_parcial2: Mapped[date | None] = mapped_column(Date)
    fecha_inicio_parcial3: Mapped[date | None] = mapped_column(Date)
    fecha_fin_parcial3: Mapped[date | None] = mapped_column(Date)


class UniGrupoPeriodo(BaseUniversidad):
    __tablename__ = "uni_grupos_periodo"

    periodo_codigo: Mapped[str] = mapped_column(
        ForeignKey("uni_periodos.codigo"), primary_key=True
    )
    matricula: Mapped[str] = mapped_column(
        ForeignKey("uni_alumnos.matricula"), primary_key=True
    )
    grupo: Mapped[str] = mapped_column(String(40), primary_key=True, nullable=False, default="")


class UniDiaHabil(BaseUniversidad):
    __tablename__ = "uni_dias_habiles"

    fecha: Mapped[date] = mapped_column(Date, primary_key=True)


class UniImportacion(BaseUniversidad):
    __tablename__ = "uni_importaciones"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    archivo: Mapped[str] = mapped_column(String(80), nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    filas_leidas: Mapped[int] = mapped_column(Integer, nullable=False)
    filas_importadas: Mapped[int] = mapped_column(Integer, nullable=False)
    importado_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    observaciones: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict
    )


CSV_DIR = Path(settings.university_csv_dir)
RUTA_MIGRACION_RFID = Path(__file__).resolve().parent / "sql" / "universidad_rfid.sql"

ARCHIVOS = {
    "alumnos.csv": (
        "matricula",
        "nombres",
        "licenciatura",
        "rfid",
    ),
    "licenciaturas.csv": (
        "id",
        "nombre",
    ),
    "periodo.csv": (
        "id",
        "fecha_inicio",
        "fecha_fin",
        "tipo",
        "fecha_inicio_parcial1",
        "fecha_fin_parcial1",
        "fecha_inicio_parcial2",
        "fecha_fin_parcial2",
        "fecha_inicio_parcial3",
        "fecha_fin_parcial3",
        "actual",
    ),
    "grupos_periodo.csv": (
        "periodo",
        "matricula",
        "grupo",
        "sala",
        "num_pc",
        "hora_entrada",
        "hora_salida",
    ),
    "dias_habiles.csv": ("fecha",),
}

CARRERAS_CANONICAS = {
    "MSP09": "Maestría en Salud Pública",
    "MGE10": "Maestría en Gobierno Electrónico",
    "T1": "Trabajadores",
}


def limpiar(valor: str | None) -> str | None:
    if valor is None:
        return None
    texto = " ".join(str(valor).strip().split())
    if texto.upper() in {"", "NULL", "NONE"}:
        return None
    return texto


def normalizar_rfid(valor: str | None) -> str | None:
    """Normaliza el RFID del CSV al código de 10 dígitos del lector."""
    texto = limpiar(valor)
    if texto is None or not texto.isdigit() or texto == "0":
        return None
    if len(texto) > 10:
        return None
    return texto.zfill(10)


def sha256_archivo(ruta: Path) -> str:
    digest = hashlib.sha256()
    with ruta.open("rb") as archivo:
        for bloque in iter(lambda: archivo.read(1024 * 1024), b""):
            digest.update(bloque)
    return digest.hexdigest()


def leer_csv(nombre: str) -> tuple[list[dict[str, str | None]], str]:
    if nombre not in ARCHIVOS:
        raise ValueError(f"Archivo no permitido: {nombre}")

    ruta = CSV_DIR / nombre
    if not ruta.is_file():
        raise FileNotFoundError(f"No existe: {ruta}")

    digest = sha256_archivo(ruta)
    esperado = ARCHIVOS[nombre]

    with ruta.open("r", encoding="utf-8-sig", newline="") as archivo:
        lector = csv.DictReader(archivo)

        if tuple(lector.fieldnames or ()) != esperado:
            raise ValueError(
                f"Cabecera inválida en {nombre}. "
                f"Esperado: {esperado}. Encontrado: {tuple(lector.fieldnames or ())}"
            )

        filas: list[dict[str, str | None]] = []

        for numero, fila in enumerate(lector, start=2):
            if None in fila or any(valor is None for valor in fila.values()):
                raise ValueError(f"Fila {numero} con columnas faltantes o sobrantes en {nombre}")

            filas.append({limpiar(clave): limpiar(valor) for clave, valor in fila.items()})

    return filas, digest


def fecha_iso(valor: str | None) -> date | None:
    texto = limpiar(valor)
    if texto is None:
        return None
    return date.fromisoformat(texto)


def bool_si(valor: str | None) -> bool:
    texto = limpiar(valor)
    return texto is not None and texto.upper() == "SI"


def tipo_persona(codigo: str | None) -> str:
    return "trabajador" if codigo == "T1" else "alumno"


def nombre_carrera(codigo: str, nombre: str | None) -> str:
    return CARRERAS_CANONICAS.get(codigo, nombre or codigo)


def preparar_licenciaturas(
    filas: list[dict[str, str | None]], notas: list[str]
) -> list[dict[str, Any]]:
    resultado: list[dict[str, Any]] = []
    vistos: set[str] = set()

    for fila in filas:
        codigo = limpiar(fila["id"])
        if not codigo or codigo in vistos:
            continue

        vistos.add(codigo)

        if codigo == "MGE10":
            notas.append("MGE10 corregida a Maestría en Gobierno Electrónico")
        elif codigo == "MSP09":
            notas.append("MSP09 confirmada como Maestría en Salud Pública")
        elif codigo == "T1":
            notas.append("T1 marcada como trabajador")

        resultado.append(
            {
                "codigo": codigo,
                "nombre": nombre_carrera(codigo, limpiar(fila["nombre"])),
                "tipo_persona": tipo_persona(codigo),
            }
        )

    return resultado


def preparar_alumnos(
    filas: list[dict[str, str | None]], notas: list[str]
) -> list[dict[str, Any]]:
    resultado: list[dict[str, Any]] = []
    vistos: set[str] = set()
    rfid_vistos: dict[str, str] = {}
    rfid_duplicados: set[str] = set()
    rfid_invalidos = 0
    omitidas = 0

    for fila in filas:
        matricula = limpiar(fila["matricula"])
        if not matricula or matricula in vistos:
            omitidas += 1
            continue

        vistos.add(matricula)
        codigo = limpiar(fila["licenciatura"])
        rfid = normalizar_rfid(fila["rfid"])

        if rfid is None and limpiar(fila["rfid"]) is not None:
            rfid_invalidos += 1
        if rfid is not None:
            anterior = rfid_vistos.get(rfid)
            if anterior is not None and anterior != matricula:
                rfid_duplicados.add(rfid)
            else:
                rfid_vistos[rfid] = matricula

        resultado.append(
            {
                "matricula": matricula,
                "nombres": limpiar(fila["nombres"]),
                "licenciatura_codigo": codigo,
                "tipo_persona": tipo_persona(codigo),
                "rfid": rfid,
            }
        )

    if omitidas:
        notas.append(f"alumnos.csv: {omitidas} filas omitidas por matrícula vacía o duplicada")
    if rfid_invalidos:
        notas.append(f"alumnos.csv: {rfid_invalidos} RFID inválidos ignorados")
    if rfid_duplicados:
        notas.append(
            "alumnos.csv: "
            f"{len(rfid_duplicados)} RFID compartidos por varias matrículas; "
            "se resolverán como conflicto al registrar"
        )

    return resultado


def preparar_periodos(
    filas: list[dict[str, str | None]], notas: list[str]
) -> list[dict[str, Any]]:
    resultado: list[dict[str, Any]] = []
    vistos: set[str] = set()

    for fila in filas:
        codigo = limpiar(fila["id"])
        if not codigo or codigo in vistos:
            continue

        vistos.add(codigo)

        inicio = fecha_iso(fila["fecha_inicio"])
        fin = fecha_iso(fila["fecha_fin"])

        if codigo == "2024-2025A" and fin == date(2024, 2, 10):
            fin = date(2025, 2, 10)
            notas.append("2024-2025A: fecha_fin corregida de 2024-02-10 a 2025-02-10")

        if inicio is not None and fin is not None and fin < inicio:
            raise ValueError(f"Periodo {codigo} tiene fecha_fin anterior a fecha_inicio")

        resultado.append(
            {
                "codigo": codigo,
                "fecha_inicio": inicio,
                "fecha_fin": fin,
                "tipo": limpiar(fila["tipo"]),
                "actual": bool_si(fila["actual"]),
                "fecha_inicio_parcial1": fecha_iso(fila["fecha_inicio_parcial1"]),
                "fecha_fin_parcial1": fecha_iso(fila["fecha_fin_parcial1"]),
                "fecha_inicio_parcial2": fecha_iso(fila["fecha_inicio_parcial2"]),
                "fecha_fin_parcial2": fecha_iso(fila["fecha_fin_parcial2"]),
                "fecha_inicio_parcial3": fecha_iso(fila["fecha_inicio_parcial3"]),
                "fecha_fin_parcial3": fecha_iso(fila["fecha_fin_parcial3"]),
            }
        )

    return resultado


def preparar_grupos(
    filas: list[dict[str, str | None]],
    matriculas_validas: set[str],
    periodos_validos: set[str],
    notas: list[str],
) -> list[dict[str, Any]]:
    resultado: list[dict[str, Any]] = []
    vistos: set[tuple[str, str, str]] = set()
    omitidas = 0

    for fila in filas:
        periodo = limpiar(fila["periodo"])
        matricula = limpiar(fila["matricula"])
        grupo = limpiar(fila["grupo"]) or ""

        if (
            not periodo
            or not matricula
            or periodo not in periodos_validos
            or matricula not in matriculas_validas
        ):
            omitidas += 1
            continue

        clave = (periodo, matricula, grupo)
        if clave in vistos:
            continue

        vistos.add(clave)

        resultado.append(
            {
                "periodo_codigo": periodo,
                "matricula": matricula,
                "grupo": grupo,
            }
        )

    if omitidas:
        notas.append(f"grupos_periodo.csv: {omitidas} filas omitidas por FK inválida")

    return resultado


def preparar_dias_habiles(
    filas: list[dict[str, str | None]], notas: list[str]
) -> list[dict[str, Any]]:
    resultado: list[dict[str, Any]] = []
    vistos: set[date] = set()
    omitidas = 0

    for fila in filas:
        fecha = fecha_iso(fila["fecha"])
        if fecha is None or fecha in vistos:
            omitidas += 1
            continue

        vistos.add(fecha)
        resultado.append({"fecha": fecha})

    if omitidas:
        notas.append(f"dias_habiles.csv: {omitidas} filas omitidas por fecha inválida o duplicada")

    return resultado


def upsert(
    session: Any,
    modelo: Any,
    filas: list[dict[str, Any]],
    columnas_conflicto: list[str],
    tamano_lote: int = 5000,
) -> int:
    for inicio in range(0, len(filas), tamano_lote):
        lote = filas[inicio : inicio + tamano_lote]
        sentencia = insert(modelo).values(lote)
        columnas_actualizar = {
            columna: getattr(sentencia.excluded, columna)
            for columna in lote[0]
            if columna not in columnas_conflicto
        }

        if columnas_actualizar:
            sentencia = sentencia.on_conflict_do_update(
                index_elements=columnas_conflicto,
                set_=columnas_actualizar,
            )
        else:
            sentencia = sentencia.on_conflict_do_nothing(
                index_elements=columnas_conflicto
            )

        session.execute(sentencia)

    return len(filas)


def podar_obsoletos(
    session: Any,
    matriculas: set[str],
    periodos: set[str],
    fechas: set[date],
    carreras: set[str],
) -> None:
    condiciones_grupos = []
    if matriculas:
        condiciones_grupos.append(UniGrupoPeriodo.matricula.not_in(matriculas))
    if periodos:
        condiciones_grupos.append(UniGrupoPeriodo.periodo_codigo.not_in(periodos))

    if condiciones_grupos:
        session.execute(
            delete(UniGrupoPeriodo).where(or_(*condiciones_grupos))
        )

    if matriculas:
        session.execute(
            delete(UniAlumno).where(UniAlumno.matricula.not_in(matriculas))
        )

    if periodos:
        session.execute(
            delete(UniPeriodo).where(UniPeriodo.codigo.not_in(periodos))
        )

    if fechas:
        session.execute(
            delete(UniDiaHabil).where(UniDiaHabil.fecha.not_in(fechas))
        )

    if carreras:
        session.execute(
            delete(UniLicenciatura).where(UniLicenciatura.codigo.not_in(carreras))
        )


def aplicar_migracion_rfid(engine: Any) -> None:
    if not RUTA_MIGRACION_RFID.is_file():
        raise RuntimeError(f"No existe la migración de RFID: {RUTA_MIGRACION_RFID}")
    sentencias = [
        sentencia.strip()
        for sentencia in RUTA_MIGRACION_RFID.read_text(encoding="utf-8").split(";")
        if sentencia.strip()
    ]
    with engine.begin() as conn:
        for sentencia in sentencias:
            conn.execute(text(sentencia))


def main() -> None:
    url_admin = settings.university_admin_database_url
    if not url_admin:
        raise RuntimeError("Falta UNIVERSITY_ADMIN_DATABASE_URL en el entorno del backend")

    if not CSV_DIR.is_dir():
        raise RuntimeError(f"No existe el directorio de CSV: {CSV_DIR}")

    engine = create_engine(url_admin, pool_pre_ping=True)
    BaseUniversidad.metadata.create_all(engine)
    aplicar_migracion_rfid(engine)
    Sesion = sessionmaker(bind=engine, expire_on_commit=False)

    archivos: dict[str, list[dict[str, str | None]]] = {}
    hashes: dict[str, str] = {}

    for nombre in ARCHIVOS:
        filas, digest = leer_csv(nombre)
        archivos[nombre] = filas
        hashes[nombre] = digest

    notas: list[str] = []

    licenciaturas = preparar_licenciaturas(archivos["licenciaturas.csv"], notas)
    alumnos = preparar_alumnos(archivos["alumnos.csv"], notas)
    periodos = preparar_periodos(archivos["periodo.csv"], notas)

    matriculas_validas = {fila["matricula"] for fila in alumnos}
    periodos_validos = {fila["codigo"] for fila in periodos}
    carreras_validas = {fila["codigo"] for fila in licenciaturas}

    grupos = preparar_grupos(
        archivos["grupos_periodo.csv"],
        matriculas_validas,
        periodos_validos,
        notas,
    )
    dias = preparar_dias_habiles(archivos["dias_habiles.csv"], notas)

    with Sesion.begin() as session:
        conteos = {
            "licenciaturas": upsert(
                session, UniLicenciatura, licenciaturas, ["codigo"]
            ),
            "alumnos": upsert(session, UniAlumno, alumnos, ["matricula"]),
            "periodos": upsert(session, UniPeriodo, periodos, ["codigo"]),
            "grupos": upsert(
                session,
                UniGrupoPeriodo,
                grupos,
                ["periodo_codigo", "matricula", "grupo"],
            ),
            "dias_habiles": upsert(session, UniDiaHabil, dias, ["fecha"]),
        }

        podar_obsoletos(
            session,
            matriculas_validas,
            periodos_validos,
            {fila["fecha"] for fila in dias},
            carreras_validas,
        )

        importadas = {
            "alumnos.csv": conteos["alumnos"],
            "licenciaturas.csv": conteos["licenciaturas"],
            "periodo.csv": conteos["periodos"],
            "grupos_periodo.csv": conteos["grupos"],
            "dias_habiles.csv": conteos["dias_habiles"],
        }

        for nombre in ARCHIVOS:
            session.add(
                UniImportacion(
                    archivo=nombre,
                    sha256=hashes[nombre],
                    filas_leidas=len(archivos[nombre]),
                    filas_importadas=importadas[nombre],
                    observaciones={"notas": notas},
                )
            )

    print("Importación externa completada")
    for nombre in ARCHIVOS:
        print(
            f"{nombre}: leídas={len(archivos[nombre])} "
            f"importadas={importadas[nombre]} sha256={hashes[nombre]}"
        )
    print(f"Notas: {len(notas)}")


if __name__ == "__main__":
    main()