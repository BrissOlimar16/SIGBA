from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modelos import (
    EstatusAlerta,
    EstatusBeca,
    EstatusLista,
    EstatusPermiso,
    MetodoIdentificacion,
    NombreServicio,
    OrigenAsistencia,
    OrigenRegistro,
    ResultadoVerificacion,
    Rol,
    TipoAlerta,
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


class UsuarioCreate(BaseModel):
    username: str = Field(min_length=3, max_length=80, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)
    nombre: str = Field(min_length=1, max_length=120)
    rol: Rol
    cafeteria_id: int | None = None
    activo: bool = True


class UsuarioUpdate(BaseModel):
    password: str | None = Field(default=None, min_length=8, max_length=128)
    nombre: str | None = Field(default=None, min_length=1, max_length=120)
    rol: Rol | None = None
    cafeteria_id: int | None = None
    activo: bool | None = None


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


class ConsentimientoCreate(BaseModel):
    aceptado: bool = True
    version_politica: str = Field(default="v1", min_length=1, max_length=20)


class ConsentimientoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    estudiante_id: int
    aceptado: bool
    fecha_aceptacion: datetime | None
    version_politica: str
    creado_en: datetime


class EstudianteExternoOut(BaseModel):
    matricula: str
    nombres: str
    licenciatura_codigo: str | None
    tipo_persona: str
    rfid: str | None = None
    carrera_nombre: str | None = None
    periodo_codigo: str | None = None


class RegistroEstudianteCreate(EstudianteCreate):
    periodo_id: int
    cafeteria_id: int
    verificado_externo: bool = False


class BecaCreate(BaseModel):
    estudiante_id: int
    periodo_id: int
    cafeteria_id: int
    estatus: EstatusBeca = EstatusBeca.activa


class BecaAsignarCreate(BaseModel):
    periodo_id: int
    cafeteria_id: int


class BecaCancelarCreate(BaseModel):
    motivo: str = Field(min_length=1, max_length=300)


class PromoverListaEsperaCreate(BaseModel):
    cafeteria_id: int


class CafeteriaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    activa: bool


class PeriodoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    fecha_inicio: date
    fecha_fin: date
    max_faltas: int
    umbral_alerta: int
    activo: bool
    cerrado_en: datetime | None


class PeriodoCreate(BaseModel):
    nombre: str = Field(min_length=1, max_length=40)
    fecha_inicio: date
    fecha_fin: date
    max_faltas: int = Field(default=6, ge=1, le=100)
    umbral_alerta: int = Field(default=5, ge=1, le=100)


class PeriodoUpdate(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=40)
    fecha_inicio: date | None = None
    fecha_fin: date | None = None
    max_faltas: int | None = Field(default=None, ge=1, le=100)
    umbral_alerta: int | None = Field(default=None, ge=1, le=100)


class ParcialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    periodo_id: int
    numero: int
    fecha_inicio: date
    fecha_fin: date


class ParcialCreate(BaseModel):
    numero: int = Field(ge=1, le=3)
    fecha_inicio: date
    fecha_fin: date

    @field_validator("fecha_fin")
    @classmethod
    def _validar_rango(cls, valor: date, info) -> date:
        inicio = info.data.get("fecha_inicio")
        if inicio is not None and valor < inicio:
            raise ValueError("fecha_fin no puede ser anterior a fecha_inicio")
        return valor


class ParcialUpdate(BaseModel):
    numero: int | None = Field(default=None, ge=1, le=3)
    fecha_inicio: date | None = None
    fecha_fin: date | None = None


class HorarioCafeteriaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cafeteria_id: int
    tipo_servicio_id: int
    hora_inicio: str
    hora_fin: str

    @field_validator("hora_inicio", "hora_fin", mode="before")
    @classmethod
    def _formatear_hora(cls, valor: object) -> object:
        return valor.strftime("%H:%M") if hasattr(valor, "strftime") else valor


class HorarioUpdate(BaseModel):
    hora_inicio: str = Field(pattern=r"^\d{2}:\d{2}$")
    hora_fin: str = Field(pattern=r"^\d{2}:\d{2}$")


class PeriodoCafeteriaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    periodo_id: int
    cafeteria_id: int
    cupo: int


class CupoUpdate(BaseModel):
    cupo: int = Field(ge=0, le=10000)


class CierrePeriodoRequest(BaseModel):
    motivo: str | None = Field(default=None, max_length=300)


class ResumenCierrePeriodoOut(BaseModel):
    periodo_id: int
    periodo_nombre: str
    becas_finalizadas: int
    alertas_atendidas: int
    lista_espera_descartada: int


class ActivacionPeriodoOut(BaseModel):
    periodo: "PeriodoOut"
    cierre_anterior: ResumenCierrePeriodoOut | None = None


class BecaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    estudiante_id: int
    periodo_id: int
    cafeteria_id: int
    estatus: EstatusBeca
    fecha_activacion: datetime | None
    fecha_cancelacion: datetime | None
    fecha_finalizacion: datetime | None
    motivo: str | None


class RegistroEstudianteOut(BaseModel):
    estudiante: EstudianteOut
    beca: BecaOut | None
    lista_espera_id: int | None
    mensaje: str


class ListaEsperaCreate(BaseModel):
    periodo_id: int
    nombres: str = Field(min_length=1, max_length=200)
    apellidos: str = Field(default="", max_length=200)
    matricula: str | None = Field(default=None, max_length=40)
    contacto: str | None = Field(default=None, max_length=200)
    posicion: int = Field(default=0, ge=0)


class ListaEsperaUpdate(BaseModel):
    posicion: int | None = Field(default=None, ge=0)
    estatus: EstatusLista | None = None


class ListaEsperaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    periodo_id: int
    nombres: str
    apellidos: str
    matricula: str | None
    contacto: str | None
    posicion: int
    estatus: EstatusLista
    creado_en: datetime


class FaltaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    beca_id: int
    tipo_servicio_id: int
    fecha: date
    anulada: bool
    justificada: bool
    permiso_id: int | None


class GeneracionFaltasOut(BaseModel):
    fecha: date
    tipo_servicio_id: int
    faltas_creadas: int
    alertas_creadas: int
    becas_pendientes_baja: int


class AlertaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    beca_id: int
    tipo: TipoAlerta
    estatus: EstatusAlerta
    creada_en: datetime
    atendida_por: int | None
    atendida_en: datetime | None


class AuditoriaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    usuario_id: int | None
    accion: str
    entidad: str
    entidad_id: int | None
    detalle: dict[str, object]
    creado_en: datetime


class DiaInhabilCreate(BaseModel):
    periodo_id: int
    fecha_inicio: date
    fecha_fin: date
    motivo: str | None = Field(default=None, max_length=200)

    @field_validator("fecha_fin")
    @classmethod
    def _validar_rango(cls, valor: date, info) -> date:
        inicio = info.data.get("fecha_inicio")
        if inicio is not None and valor < inicio:
            raise ValueError("fecha_fin no puede ser anterior a fecha_inicio")
        return valor


class DiaInhabilOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    periodo_id: int
    fecha_inicio: date
    fecha_fin: date
    motivo: str | None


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


class IntentoVerificacionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    estudiante_id: int | None
    cafeteria_id: int
    fecha_hora: datetime
    resultado: ResultadoVerificacion
    similitud: float | None
    motivo: str | None


class TipoServicioOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: NombreServicio
    hora_inicio: str
    hora_fin: str

    @field_validator("hora_inicio", "hora_fin", mode="before")
    @classmethod
    def _formatear_hora(cls, valor: object) -> object:
        return valor.strftime("%H:%M") if hasattr(valor, "strftime") else valor


class BajaRequest(BaseModel):
    motivo: str = Field(min_length=1, max_length=300)


class ResolverCredencialOut(BaseModel):
    estudiante_id: int
    matricula: str
    nombre_completo: str
    codigo_lector: str
    activo: bool
    beca_id: int
    cafeteria_id: int
    cafeteria_nombre: str
    mensaje: str


class EnrollFacialOut(BaseModel):
    estudiante_id: int
    registros: int
    version_modelo: str
    calidad: float
    mensaje: str


class VerificacionFacialOut(BaseModel):
    estudiante_id: int
    resultado: ResultadoVerificacion
    similitud: float | None
    liveness_score: float | None
    motivo: str | None


class RostroOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    estudiante_id: int
    version_modelo: str
    calidad: float
    creado_por: int | None
    creado_en: datetime


class AsistenciaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    beca_id: int
    cafeteria_id: int
    tipo_servicio_id: int
    fecha: date
    fecha_hora: datetime
    similitud: float | None
    liveness_score: float | None
    metodo_identificacion: MetodoIdentificacion
    origen: OrigenAsistencia
    motivo: str | None
    registrado_por: int | None
