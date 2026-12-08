from sqlalchemy.orm import Session

from app import modelos
from app.facial.motor import VERSION_MODELO


def listar(db: Session, estudiante_id: int) -> list[modelos.Rostro]:
    return (
        db.query(modelos.Rostro)
        .filter(modelos.Rostro.estudiante_id == estudiante_id)
        .order_by(modelos.Rostro.id)
        .all()
    )


def guardar(
    db: Session,
    estudiante_id: int,
    embedding: bytes,
    calidad: float,
    creado_por: int | None,
) -> modelos.Rostro:
    rostro = modelos.Rostro(
        estudiante_id=estudiante_id,
        embedding=bytes(embedding),
        version_modelo=VERSION_MODELO,
        calidad=calidad,
        creado_por=creado_por,
    )
    db.add(rostro)
    db.flush()
    return rostro


def borrar(db: Session, estudiante_id: int) -> int:
    return (
        db.query(modelos.Rostro)
        .filter(modelos.Rostro.estudiante_id == estudiante_id)
        .delete(synchronize_session=False)
    )


def embeddings_de(db: Session, estudiante_id: int) -> list[bytes]:
    return [bytes(rostro.embedding) for rostro in listar(db, estudiante_id)]


def candidatos_duplicado(db: Session, estudiante_id: int) -> list[tuple[int, bytes]]:
    registros = (
        db.query(modelos.Rostro)
        .filter(modelos.Rostro.estudiante_id != estudiante_id)
        .all()
    )
    return [(rostro.estudiante_id, bytes(rostro.embedding)) for rostro in registros]
