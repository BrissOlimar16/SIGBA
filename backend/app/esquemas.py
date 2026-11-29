from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.modelos import (
    EstatusBeca,
    EstatusPermiso,
    NombreServicio,
    OrigenRegistro,
    Rol,
    TipoCredencial,
)


class LoginRequest(BaseModel):
    username: str
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str


class TokenPar(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class MensajeOut(BaseModel):
    mensaje: str


class UsuarioOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    nombre: str
    rol: Rol
    cafeteria_id: int | None
    activo: bool


class CodigoLectorInput(BaseModel):
    codigo_lector: str = Field(min_length=10, max_length=10, pattern=r"^\d{10}$")


class CredencialCreate(CodigoLectorInput):
    tipo: TipoCredencial = TipoCredencial.credencial


class EstudianteCreate(BaseModel):
    matricula: str = Field(min_length=1, max_length=40)
    nombres: str = Field(min_length=1, max_length=200)
    apellidos: str = Field(default="", max_length=200)
    carrera_codigo: str | None = Field(default=None, max_length=20)
    carrera_nombre: str | None = Field(default=None, max_length=160)
    contacto: str | None = Field(default=None, max_length=200)
    codigo_lector: str | None = Field(default=None, min_length=10, max_length=10, pattern=r"^\d{10}$")


class EstudianteUpdate(BaseModel):
    nombres: str | None = Field(default=None, min_length=1, max_length=200)
    apellidos: str | None = Field(default=None, max_length=200)
    carrera_codigo: str | None = Field(default=None, max_length=20)
    carrera_nombre: str | None = Field(default=None, max_length=160)
    contacto: str | None = Field(default=None, max_length=200)
    activo: bool | None = None


class EstudianteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    matricula: str
    nombres: str
    apellidos: str
    carrera_codigo: str | None
    carrera_nombre: str | None
    contacto: str | None
    codigo_lector: str | None
    origen: OrigenRegistro
    verificado_externo: bool
    activo: bool


class EstudianteExternoOut(BaseModel):
    matricula: str
    nombres: str
    licenciatura_codigo: str | None
    tipo_persona: str
    carrera_nombre: str | None = None
    periodo_codigo: str | None = None


class BecaCreate(BaseModel):
    estudiante_id: int
    periodo_id: int
    cafeteria_id: int
    estatus: EstatusBeca = EstatusBeca.activa


class FaltaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    beca_id: int
    tipo_servicio_id: int
    fecha: date
    anulada: bool
    justificada: bool
    permiso_id: int | None


class PermisoCreate(BaseModel):
    justificante_url: str | None = Field(default=None, max_length=500)
    motivo: str | None = Field(default=None, max_length=300)


class PermisoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    beca_id: int
    falta_id: int
    estatus: EstatusPermiso
    justificante_url: str | None
    motivo: str | None
    autorizado_por: int | None
    autorizado_at: datetime | None


class TipoServicioOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: NombreServicio
    hora_inicio: str
    hora_fin: str


class BajaRequest(BaseModel):
    motivo: str = Field(min_length=1, max_length=300)