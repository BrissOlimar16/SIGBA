from collections.abc import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app import modelos
from app.database import get_db
from app.seguridad import decode_access_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)


def _no_autorizado() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="No autenticado",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_usuario(
    token: str | None = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> modelos.Usuario:
    if not token:
        raise _no_autorizado()
    try:
        payload = decode_access_token(token)
    except jwt.PyJWTError:
        raise _no_autorizado()

    try:
        usuario_id = int(payload["sub"])
    except (TypeError, ValueError):
        raise _no_autorizado()

    usuario = db.get(modelos.Usuario, usuario_id)
    if usuario is None or not usuario.activo:
        raise _no_autorizado()
    return usuario


def require_roles(*roles: modelos.Rol) -> Callable[..., modelos.Usuario]:
    def dependency(usuario: modelos.Usuario = Depends(get_current_usuario)) -> modelos.Usuario:
        if usuario.rol not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Permisos insuficientes",
            )
        return usuario

    return dependency
