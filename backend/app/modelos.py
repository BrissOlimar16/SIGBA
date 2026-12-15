from __future__ import annotations

from datetime import date, datetime, time
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    Numeric,
    String,
    Text,
    Time,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Rol(StrEnum):
    superadmin = "superadmin"
    admin = "admin"
    cafeteria = "cafeteria"


class EstatusBeca(StrEnum):
    activa = "activa"
    pendiente_baja = "pendiente_baja"
    cancelada = "cancelada"
    finalizada = "finalizada"


class EstatusLista(StrEnum):
    esperando = "esperando"
    promovido = "promovido"
    descartado = "descartado"


class NombreServicio(StrEnum):
    desayuno = "desayuno"
    comida = "comida"


class TipoCredencial(StrEnum):
    ficha = "ficha"
    credencial = "credencial"


class TipoAlerta(StrEnum):
    riesgo = "riesgo"
    baja = "baja"


class EstatusAlerta(StrEnum):
    pendiente = "pendiente"
    atendida = "atendida"


class ResultadoVerificacion(StrEnum):
    exitoso = "exitoso"
    fallido = "fallido"
    no_encontrado = "no_encontrado"
    duplicado = "duplicado"


class MetodoIdentificacion(StrEnum):
    credencial = "credencial"
    matricula_manual = "matricula_manual"
    rostro = "rostro"


class OrigenAsistencia(StrEnum):
    normal = "normal"
    contingencia = "contingencia"


class OrigenRegistro(StrEnum):
    externo = "externo"
    manual = "manual"


class EstatusPermiso(StrEnum):
    pendiente = "pendiente"
    autorizado = "autorizado"
    rechazado = "rechazado"


class Cafeteria(Base):
    __tablename__ = "cafeterias"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    nombre: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    activa: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))


class Usuario(Base):
    __tablename__ = "usuarios"
    __table_args__ = (
        CheckConstraint(
            "rol != 'cafeteria' OR cafeteria_id IS NOT NULL",
            name="ck_usuarios_cafeteria_requerida",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    nombre: Mapped[str] = mapped_column(String(120), nullable=False)
    rol: Mapped[Rol] = mapped_column(Enum(Rol, name="rol_usuario"), nullable=False)
    cafeteria_id: Mapped[int | None] = mapped_column(
        ForeignKey("cafeterias.id", ondelete="SET NULL"), nullable=True
    )
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class Periodo(Base):
    __tablename__ = "periodos"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    nombre: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    fecha_inicio: Mapped[date] = mapped_column(Date, nullable=False)
    fecha_fin: Mapped[date] = mapped_column(Date, nullable=False)
    max_faltas: Mapped[int] = mapped_column(Integer, nullable=False, default=6, server_default="6")
    umbral_alerta: Mapped[int] = mapped_column(Integer, nullable=False, default=5, server_default="5")
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    cerrado_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PeriodoCafeteria(Base):
    __tablename__ = "periodo_cafeteria"

    periodo_id: Mapped[int] = mapped_column(
        ForeignKey("periodos.id", ondelete="CASCADE"), primary_key=True
    )
    cafeteria_id: Mapped[int] = mapped_column(
        ForeignKey("cafeterias.id", ondelete="CASCADE"), primary_key=True
    )
    cupo: Mapped[int] = mapped_column(Integer, nullable=False, default=100, server_default="100")


class Parcial(Base):
    __tablename__ = "parciales"
    __table_args__ = (UniqueConstraint("periodo_id", "numero", name="uq_parciales_periodo_numero"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    periodo_id: Mapped[int] = mapped_column(
        ForeignKey("periodos.id", ondelete="CASCADE"), nullable=False
    )
    numero: Mapped[int] = mapped_column(Integer, nullable=False)
    fecha_inicio: Mapped[date] = mapped_column(Date, nullable=False)
    fecha_fin: Mapped[date] = mapped_column(Date, nullable=False)


class TipoServicio(Base):
    __tablename__ = "tipos_servicio"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    nombre: Mapped[NombreServicio] = mapped_column(
        Enum(NombreServicio, name="nombre_servicio"), nullable=False, unique=True
    )
    hora_inicio: Mapped[time] = mapped_column(Time, nullable=False)
    hora_fin: Mapped[time] = mapped_column(Time, nullable=False)


class HorarioCafeteria(Base):
    __tablename__ = "horarios_cafeteria"

    cafeteria_id: Mapped[int] = mapped_column(
        ForeignKey("cafeterias.id", ondelete="CASCADE"), primary_key=True
    )
    tipo_servicio_id: Mapped[int] = mapped_column(
        ForeignKey("tipos_servicio.id", ondelete="CASCADE"), primary_key=True
    )
    hora_inicio: Mapped[time] = mapped_column(Time, nullable=False)
    hora_fin: Mapped[time] = mapped_column(Time, nullable=False)


class DiaInhabil(Base):
    __tablename__ = "dias_inhabiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    periodo_id: Mapped[int] = mapped_column(
        ForeignKey("periodos.id", ondelete="CASCADE"), nullable=False
    )
    fecha_inicio: Mapped[date] = mapped_column(Date, nullable=False)
    fecha_fin: Mapped[date] = mapped_column(Date, nullable=False)
    motivo: Mapped[str | None] = mapped_column(String(200))
    creado_por: Mapped[int | None] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )


class Estudiante(Base):
    __tablename__ = "estudiantes"
    __table_args__ = (
        Index(
            "uq_estudiantes_codigo_lector_activos",
            "codigo_lector",
            unique=True,
            postgresql_where=text("activo = true AND codigo_lector IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    matricula: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    nombres: Mapped[str] = mapped_column(String(200), nullable=False)
    apellidos: Mapped[str] = mapped_column(String(200), nullable=False, default="", server_default="")
    carrera_codigo: Mapped[str | None] = mapped_column(String(20))
    carrera_nombre: Mapped[str | None] = mapped_column(String(160))
    contacto: Mapped[str | None] = mapped_column(String(200))
    codigo_lector: Mapped[str | None] = mapped_column(String(10))
    origen: Mapped[OrigenRegistro] = mapped_column(
        Enum(OrigenRegistro, name="origen_registro"),
        nullable=False,
        default=OrigenRegistro.manual,
        server_default="manual",
    )
    verificado_externo: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    activo: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    actualizado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class Credencial(Base):
    __tablename__ = "credenciales"
    __table_args__ = (
        Index(
            "uq_credenciales_codigo_lector_activas",
            "codigo_lector",
            unique=True,
            postgresql_where=text("activa = true AND codigo_lector IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    estudiante_id: Mapped[int] = mapped_column(
        ForeignKey("estudiantes.id", ondelete="CASCADE"), nullable=False
    )
    codigo_lector: Mapped[str | None] = mapped_column(String(10))
    tipo: Mapped[TipoCredencial] = mapped_column(
        Enum(TipoCredencial, name="tipo_credencial"), nullable=False
    )
    activa: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    creada_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    desactivada_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Beca(Base):
    __tablename__ = "becas"
    __table_args__ = (UniqueConstraint("estudiante_id", "periodo_id", name="uq_becas_estudiante_periodo"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    estudiante_id: Mapped[int] = mapped_column(
        ForeignKey("estudiantes.id", ondelete="CASCADE"), nullable=False
    )
    periodo_id: Mapped[int] = mapped_column(
        ForeignKey("periodos.id", ondelete="CASCADE"), nullable=False
    )
    cafeteria_id: Mapped[int] = mapped_column(
        ForeignKey("cafeterias.id", ondelete="RESTRICT"), nullable=False
    )
    estatus: Mapped[EstatusBeca] = mapped_column(
        Enum(EstatusBeca, name="estatus_beca"),
        nullable=False,
        default=EstatusBeca.activa,
        server_default="activa",
    )
    fecha_activacion: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    fecha_cancelacion: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    fecha_finalizacion: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    motivo: Mapped[str | None] = mapped_column(String(300))


class ListaEspera(Base):
    __tablename__ = "lista_espera"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    periodo_id: Mapped[int] = mapped_column(
        ForeignKey("periodos.id", ondelete="CASCADE"), nullable=False
    )
    nombres: Mapped[str] = mapped_column(String(200), nullable=False)
    apellidos: Mapped[str] = mapped_column(String(200), nullable=False, default="", server_default="")
    matricula: Mapped[str | None] = mapped_column(String(40))
    contacto: Mapped[str | None] = mapped_column(String(200))
    posicion: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    estatus: Mapped[EstatusLista] = mapped_column(
        Enum(EstatusLista, name="estatus_lista"),
        nullable=False,
        default=EstatusLista.esperando,
        server_default="esperando",
    )
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class Rostro(Base):
    __tablename__ = "rostros"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    estudiante_id: Mapped[int] = mapped_column(
        ForeignKey("estudiantes.id", ondelete="CASCADE"), nullable=False
    )
    embedding: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    version_modelo: Mapped[str] = mapped_column(String(80), nullable=False)
    calidad: Mapped[float] = mapped_column(Numeric(5, 4), nullable=False)
    creado_por: Mapped[int | None] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class Asistencia(Base):
    __tablename__ = "asistencias"
    __table_args__ = (
        UniqueConstraint(
            "beca_id",
            "fecha",
            "tipo_servicio_id",
            name="uq_asistencias_beca_fecha_servicio",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    beca_id: Mapped[int] = mapped_column(ForeignKey("becas.id", ondelete="CASCADE"), nullable=False)
    cafeteria_id: Mapped[int] = mapped_column(
        ForeignKey("cafeterias.id", ondelete="RESTRICT"), nullable=False
    )
    tipo_servicio_id: Mapped[int] = mapped_column(
        ForeignKey("tipos_servicio.id", ondelete="RESTRICT"), nullable=False
    )
    fecha: Mapped[date] = mapped_column(Date, nullable=False)
    fecha_hora: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    similitud: Mapped[float | None] = mapped_column(Numeric(5, 4))
    liveness_score: Mapped[float | None] = mapped_column(Numeric(7, 4))
    metodo_identificacion: Mapped[MetodoIdentificacion] = mapped_column(
        Enum(MetodoIdentificacion, name="metodo_identificacion"), nullable=False
    )
    origen: Mapped[OrigenAsistencia] = mapped_column(
        Enum(OrigenAsistencia, name="origen_asistencia"),
        nullable=False,
        default=OrigenAsistencia.normal,
        server_default="normal",
    )
    motivo: Mapped[str | None] = mapped_column(String(300))
    registrado_por: Mapped[int | None] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )


class Permiso(Base):
    __tablename__ = "permisos"
    __table_args__ = (UniqueConstraint("falta_id", name="uq_permisos_falta"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    beca_id: Mapped[int] = mapped_column(ForeignKey("becas.id", ondelete="CASCADE"), nullable=False)
    falta_id: Mapped[int] = mapped_column(ForeignKey("faltas.id", ondelete="CASCADE"), nullable=False)
    estatus: Mapped[EstatusPermiso] = mapped_column(
        Enum(EstatusPermiso, name="estatus_permiso"),
        nullable=False,
        default=EstatusPermiso.pendiente,
        server_default="pendiente",
    )
    justificante_url: Mapped[str | None] = mapped_column(String(500))
    motivo: Mapped[str | None] = mapped_column(String(300))
    creado_por: Mapped[int | None] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )
    autorizado_por: Mapped[int | None] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )
    autorizado_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class Falta(Base):
    __tablename__ = "faltas"
    __table_args__ = (
        UniqueConstraint("beca_id", "fecha", "tipo_servicio_id", name="uq_faltas_beca_fecha_servicio"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    beca_id: Mapped[int] = mapped_column(ForeignKey("becas.id", ondelete="CASCADE"), nullable=False)
    tipo_servicio_id: Mapped[int] = mapped_column(
        ForeignKey("tipos_servicio.id", ondelete="RESTRICT"), nullable=False
    )
    fecha: Mapped[date] = mapped_column(Date, nullable=False)
    anulada: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    motivo_anulacion: Mapped[str | None] = mapped_column(String(300))
    anulada_por: Mapped[int | None] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )
    justificada: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    permiso_id: Mapped[int | None] = mapped_column(
        ForeignKey(
            "permisos.id",
            ondelete="SET NULL",
            use_alter=True,
            name="fk_faltas_permiso",
        ),
        nullable=True,
    )
    justificada_por: Mapped[int | None] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )
    justificada_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Alerta(Base):
    __tablename__ = "alertas"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    beca_id: Mapped[int] = mapped_column(ForeignKey("becas.id", ondelete="CASCADE"), nullable=False)
    tipo: Mapped[TipoAlerta] = mapped_column(Enum(TipoAlerta, name="tipo_alerta"), nullable=False)
    estatus: Mapped[EstatusAlerta] = mapped_column(
        Enum(EstatusAlerta, name="estatus_alerta"),
        nullable=False,
        default=EstatusAlerta.pendiente,
        server_default="pendiente",
    )
    creada_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    atendida_por: Mapped[int | None] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )
    atendida_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class IntentoVerificacion(Base):
    __tablename__ = "intentos_verificacion"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    estudiante_id: Mapped[int | None] = mapped_column(
        ForeignKey("estudiantes.id", ondelete="SET NULL"), nullable=True
    )
    cafeteria_id: Mapped[int] = mapped_column(
        ForeignKey("cafeterias.id", ondelete="RESTRICT"), nullable=False
    )
    fecha_hora: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    resultado: Mapped[ResultadoVerificacion] = mapped_column(
        Enum(ResultadoVerificacion, name="resultado_verificacion"), nullable=False
    )
    similitud: Mapped[float | None] = mapped_column(Numeric(5, 4))
    motivo: Mapped[str | None] = mapped_column(String(300))


class Auditoria(Base):
    __tablename__ = "auditoria"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    usuario_id: Mapped[int | None] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )
    accion: Mapped[str] = mapped_column(String(120), nullable=False)
    entidad: Mapped[str] = mapped_column(String(80), nullable=False)
    entidad_id: Mapped[int | None] = mapped_column(Integer)
    detalle: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb")
    )
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("usuarios.id", ondelete="CASCADE"), nullable=False
    )
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revocado: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class Consentimiento(Base):
    __tablename__ = "consentimientos"
    __table_args__ = (
        UniqueConstraint(
            "estudiante_id",
            "version_politica",
            name="uq_consentimientos_estudiante_version",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    estudiante_id: Mapped[int] = mapped_column(
        ForeignKey("estudiantes.id", ondelete="CASCADE"), nullable=False
    )
    aceptado: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    fecha_aceptacion: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    version_politica: Mapped[str] = mapped_column(
        String(20), nullable=False, default="v1", server_default="v1"
    )
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
