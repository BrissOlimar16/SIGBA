from datetime import UTC, date, datetime
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response, status
from jinja2 import Environment, FileSystemLoader, select_autoescape
from sqlalchemy.orm import Session
from weasyprint import HTML

from app import modelos
from app.database import get_db
from app.dependencias import require_roles
from app.modelos import EstatusBeca, Rol

router = APIRouter(prefix="/api/reportes", tags=["reportes"])

PLANTILLAS = Path(__file__).parent / "plantillas"
_entorno = Environment(
    loader=FileSystemLoader(PLANTILLAS),
    autoescape=select_autoescape(["html", "xml"]),
)
_plantilla = _entorno.get_template("reporte.html")

NOMBRE_ESTATUS = {
    EstatusBeca.activa: "Activa",
    EstatusBeca.pendiente_baja: "Pendiente de baja",
    EstatusBeca.cancelada: "Cancelada",
    EstatusBeca.finalizada: "Finalizada",
}


def _rango(
    db: Session,
    periodo: modelos.Periodo,
    parcial_id: int | None,
) -> tuple[date, date, modelos.Parcial | None]:
    if parcial_id is None:
        return periodo.fecha_inicio, periodo.fecha_fin, None
    parcial = db.get(modelos.Parcial, parcial_id)
    if parcial is None or parcial.periodo_id != periodo.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Parcial no encontrado para el periodo",
        )
    return parcial.fecha_inicio, parcial.fecha_fin, parcial


@router.get("/periodos/{periodo_id}/pdf")
def reporte_periodo(
    periodo_id: int,
    cafeteria_id: int | None = None,
    parcial_id: int | None = None,
    db: Session = Depends(get_db),
    _: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> Response:
    periodo = db.get(modelos.Periodo, periodo_id)
    if periodo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Periodo no encontrado")
    inicio, fin, parcial = _rango(db, periodo, parcial_id)

    cafeteria = None
    if cafeteria_id is not None:
        cafeteria = db.get(modelos.Cafeteria, cafeteria_id)
        if cafeteria is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Cafetería no encontrada"
            )

    consulta_becas = db.query(modelos.Beca).filter(modelos.Beca.periodo_id == periodo.id)
    if cafeteria is not None:
        consulta_becas = consulta_becas.filter(modelos.Beca.cafeteria_id == cafeteria.id)
    becas = consulta_becas.all()
    beca_ids = [beca.id for beca in becas]

    estudiantes = {}
    if beca_ids:
        estudiante_ids = {beca.estudiante_id for beca in becas}
        estudiantes = {
            estudiante.id: estudiante
            for estudiante in db.query(modelos.Estudiante)
            .filter(modelos.Estudiante.id.in_(estudiante_ids))
            .all()
        }
        cafeterias = {
            fila.id: fila.nombre
            for fila in db.query(modelos.Cafeteria)
            .filter(modelos.Cafeteria.id.in_({beca.cafeteria_id for beca in becas}))
            .all()
        }
        asistencias = (
            db.query(modelos.Asistencia)
            .filter(
                modelos.Asistencia.beca_id.in_(beca_ids),
                modelos.Asistencia.fecha >= inicio,
                modelos.Asistencia.fecha <= fin,
            )
            .all()
        )
        faltas = (
            db.query(modelos.Falta)
            .filter(
                modelos.Falta.beca_id.in_(beca_ids),
                modelos.Falta.fecha >= inicio,
                modelos.Falta.fecha <= fin,
                modelos.Falta.anulada.is_(False),
            )
            .all()
        )
    else:
        cafeterias = {}
        asistencias = []
        faltas = []

    asistencia_por_beca: dict[int, int] = {}
    for asistencia in asistencias:
        asistencia_por_beca[asistencia.beca_id] = (
            asistencia_por_beca.get(asistencia.beca_id, 0) + 1
        )
    faltas_por_beca: dict[int, int] = {}
    justificadas_por_beca: dict[int, int] = {}
    for falta in faltas:
        if falta.justificada:
            justificadas_por_beca[falta.beca_id] = (
                justificadas_por_beca.get(falta.beca_id, 0) + 1
            )
        else:
            faltas_por_beca[falta.beca_id] = faltas_por_beca.get(falta.beca_id, 0) + 1

    filas = []
    for beca in sorted(
        becas,
        key=lambda item: (
            estudiantes.get(item.estudiante_id).nombres
            if estudiantes.get(item.estudiante_id)
            else ""
        ),
    ):
        estudiante = estudiantes.get(beca.estudiante_id)
        total_asistencias = asistencia_por_beca.get(beca.id, 0)
        total_faltas = faltas_por_beca.get(beca.id, 0)
        total_justificadas = justificadas_por_beca.get(beca.id, 0)
        denominador = total_asistencias + total_faltas
        cumplimiento = (
            f"{round((total_asistencias / denominador) * 100)}%" if denominador else "—"
        )
        filas.append(
            {
                "matricula": estudiante.matricula if estudiante else "—",
                "nombre": (
                    f"{estudiante.nombres} {estudiante.apellidos}".strip()
                    if estudiante
                    else f"Estudiante {beca.estudiante_id}"
                ),
                "cafeteria": cafeterias.get(beca.cafeteria_id, f"Cafetería {beca.cafeteria_id}"),
                "estatus": NOMBRE_ESTATUS.get(beca.estatus, beca.estatus.value),
                "asistencias": total_asistencias,
                "faltas": total_faltas,
                "justificadas": total_justificadas,
                "cumplimiento": cumplimiento,
            }
        )

    resumen = {
        "becas": len(becas),
        "activas": sum(
            1 for beca in becas if beca.estatus in (EstatusBeca.activa, EstatusBeca.pendiente_baja)
        ),
        "asistencias": len(asistencias),
        "faltas_vigentes": len(faltas) - sum(justificadas_por_beca.values()),
        "faltas_justificadas": sum(justificadas_por_beca.values()),
    }
    html = _plantilla.render(
        periodo=periodo,
        parcial=parcial,
        cafeteria=cafeteria,
        inicio=inicio.isoformat(),
        fin=fin.isoformat(),
        generado_en=datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC"),
        resumen=resumen,
        filas=filas,
    )
    pdf = HTML(string=html).write_pdf()
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": (
                f'attachment; filename="reporte-periodo-{periodo.id}.pdf"'
            )
        },
    )
