from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import modelos
from app.database import get_db
from app.dependencias import require_roles
from app.esquemas import UsuarioCreate, UsuarioOut, UsuarioUpdate
from app.modelos import Rol
from app.seguridad import hash_password

router = APIRouter(prefix="/api/usuarios", tags=["usuarios"])


def _auditar(db: Session, usuario_id: int, accion: str, entidad_id: int, detalle: dict) -> None:
    db.add(
        modelos.Auditoria(
            usuario_id=usuario_id,
            accion=accion,
            entidad="usuarios",
            entidad_id=entidad_id,
            detalle=detalle,
        )
    )


def _cafeteria_para(
    db: Session,
    rol: Rol,
    cafeteria_id: int | None,
) -> int | None:
    if rol != Rol.cafeteria:
        return None
    if cafeteria_id is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="La cafetería es obligatoria para el rol cafeteria",
        )
    cafeteria = db.get(modelos.Cafeteria, cafeteria_id)
    if cafeteria is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cafetería no encontrada")
    if not cafeteria.activa:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="La cafetería está inactiva",
        )
    return cafeteria.id


@router.get("", response_model=list[UsuarioOut])
def listar_usuarios(
    rol: Rol | None = None,
    activo: bool | None = None,
    db: Session = Depends(get_db),
    _: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> list[modelos.Usuario]:
    consulta = db.query(modelos.Usuario)
    if rol is not None:
        consulta = consulta.filter(modelos.Usuario.rol == rol)
    if activo is not None:
        consulta = consulta.filter(modelos.Usuario.activo.is_(activo))
    return consulta.order_by(modelos.Usuario.username).all()


@router.get("/{usuario_id}", response_model=UsuarioOut)
def obtener_usuario(
    usuario_id: int,
    db: Session = Depends(get_db),
    _: modelos.Usuario = Depends(require_roles(Rol.superadmin, Rol.admin)),
) -> modelos.Usuario:
    usuario = db.get(modelos.Usuario, usuario_id)
    if usuario is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")
    return usuario


@router.post("", response_model=UsuarioOut, status_code=status.HTTP_201_CREATED)
def crear_usuario(
    datos: UsuarioCreate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin)),
) -> modelos.Usuario:
    existente = (
        db.query(modelos.Usuario.id)
        .filter(modelos.Usuario.username == datos.username)
        .first()
    )
    if existente is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username ya registrado")

    cafeteria_id = _cafeteria_para(db, datos.rol, datos.cafeteria_id)
    nuevo = modelos.Usuario(
        username=datos.username,
        password_hash=hash_password(datos.password),
        nombre=datos.nombre,
        rol=datos.rol,
        cafeteria_id=cafeteria_id,
        activo=datos.activo,
    )
    db.add(nuevo)
    db.flush()
    _auditar(db, usuario.id, "alta_usuario", nuevo.id, {"rol": datos.rol.value})
    db.commit()
    return nuevo


@router.patch("/{usuario_id}", response_model=UsuarioOut)
def actualizar_usuario(
    usuario_id: int,
    datos: UsuarioUpdate,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(require_roles(Rol.superadmin)),
) -> modelos.Usuario:
    objetivo = db.get(modelos.Usuario, usuario_id)
    if objetivo is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")

    cambios = datos.model_dump(exclude_unset=True)
    if "activo" in cambios and cambios["activo"] is False and objetivo.id == usuario.id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No puedes desactivar tu propio usuario",
        )

    siguiente_rol = cambios.get("rol") or objetivo.rol
    siguiente_cafeteria = cambios.get("cafeteria_id", objetivo.cafeteria_id)
    cafeteria_id = _cafeteria_para(db, siguiente_rol, siguiente_cafeteria)

    if cambios.get("password") is not None:
        objetivo.password_hash = hash_password(cambios["password"])
    if cambios.get("nombre") is not None:
        objetivo.nombre = cambios["nombre"]
    if cambios.get("rol") is not None:
        objetivo.rol = siguiente_rol
    if "cafeteria_id" in cambios or cambios.get("rol") is not None:
        objetivo.cafeteria_id = cafeteria_id
    if cambios.get("activo") is not None:
        objetivo.activo = cambios["activo"]

    _auditar(
        db,
        usuario.id,
        "edicion_usuario",
        objetivo.id,
        {"campos": sorted(cambios)},
    )
    db.commit()
    return objetivo
