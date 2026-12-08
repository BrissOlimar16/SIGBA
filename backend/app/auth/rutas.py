from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import modelos
from app.database import get_db
from app.dependencias import get_current_usuario
from app.esquemas import LoginRequest, MensajeOut, RefreshRequest, TokenPar
from app.seguridad import (
    create_access_token,
    create_refresh_token,
    hash_refresh_token,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["autenticación"])


def _emitir_tokens(db: Session, usuario: modelos.Usuario, accion: str) -> TokenPar:
    access_token = create_access_token(str(usuario.id), usuario.rol.value)
    refresh_token, token_hash, expires_at = create_refresh_token()
    db.add(
        modelos.RefreshToken(
            usuario_id=usuario.id,
            token_hash=token_hash,
            expires_at=expires_at,
        )
    )
    db.add(
        modelos.Auditoria(
            usuario_id=usuario.id,
            accion=accion,
            entidad="usuarios",
            entidad_id=usuario.id,
            detalle={},
        )
    )
    return TokenPar(access_token=access_token, refresh_token=refresh_token)


def _credenciales_invalidas() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Credenciales inválidas",
        headers={"WWW-Authenticate": "Bearer"},
    )


@router.post("/login", response_model=TokenPar)
def login(datos: LoginRequest, db: Session = Depends(get_db)) -> TokenPar:
    usuario = db.query(modelos.Usuario).filter(modelos.Usuario.username == datos.username).first()
    if usuario is None or not usuario.activo or not verify_password(datos.password, usuario.password_hash):
        raise _credenciales_invalidas()
    return _emitir_tokens(db, usuario, "login")


@router.post("/refresh", response_model=TokenPar)
def refresh(datos: RefreshRequest, db: Session = Depends(get_db)) -> TokenPar:
    token_hash = hash_refresh_token(datos.refresh_token)
    registro = (
        db.query(modelos.RefreshToken)
        .filter(
            modelos.RefreshToken.token_hash == token_hash,
            modelos.RefreshToken.revocado.is_(False),
            modelos.RefreshToken.expires_at > datetime.now(UTC),
        )
        .first()
    )
    if registro is None:
        raise _credenciales_invalidas()

    usuario = db.get(modelos.Usuario, registro.usuario_id)
    if usuario is None or not usuario.activo:
        raise _credenciales_invalidas()

    registro.revocado = True
    return _emitir_tokens(db, usuario, "refresh")


@router.post("/logout", response_model=MensajeOut)
def logout(
    datos: RefreshRequest,
    db: Session = Depends(get_db),
    usuario: modelos.Usuario = Depends(get_current_usuario),
) -> MensajeOut:
    registro = (
        db.query(modelos.RefreshToken)
        .filter(
            modelos.RefreshToken.token_hash == hash_refresh_token(datos.refresh_token),
            modelos.RefreshToken.usuario_id == usuario.id,
            modelos.RefreshToken.revocado.is_(False),
        )
        .first()
    )
    if registro is not None:
        registro.revocado = True
        db.add(
            modelos.Auditoria(
                usuario_id=usuario.id,
                accion="logout",
                entidad="usuarios",
                entidad_id=usuario.id,
                detalle={},
            )
        )
    return MensajeOut(mensaje="Sesión cerrada")
