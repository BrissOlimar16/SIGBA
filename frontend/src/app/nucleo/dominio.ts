/**
 * Modelos de DOMINIO alineados con el contrato del backend (`feature/base-datos`).
 *
 * Nomenclatura snake_case igual que `backend/app/esquemas.py`. Se usan AHORA
 * con datos mock, pero son el contrato que `HttpXRepository` consumirá en la
 * fase posterior de integración. No confundir con los tipos de VISTA (`modelos.ts`).
 */

// ---------- Auth ----------
export type Rol = 'superadmin' | 'admin' | 'cafeteria';

export interface UsuarioOut {
  id: number;
  username: string;
  nombre: string;
  rol: Rol;
  cafeteria_id: number | null;
  activo: boolean;
}

export interface UsuarioCreate {
  username: string;
  password: string;
  nombre: string;
  rol: Rol;
  cafeteria_id?: number | null;
  activo?: boolean;
}

export interface UsuarioUpdate {
  password?: string;
  nombre?: string;
  rol?: Rol;
  cafeteria_id?: number | null;
  activo?: boolean;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RefreshRequest {
  refresh_token: string;
}

export interface TokenPar {
  access_token: string;
  refresh_token: string;
  token_type: 'bearer' | string;
}

export interface MensajeOut {
  mensaje: string;
}

/** Payload JWT access token (HS256). No se verifica la firma en el frontend. */
export interface AccessTokenPayload {
  sub: string;
  rol: Rol;
  typ: 'access' | string;
  iat: number;
  exp: number;
}

// ---------- Estudiantes ----------
export type OrigenRegistro = 'externo' | 'manual';
export type TipoCredencial = 'ficha' | 'credencial';

export interface EstudianteOut {
  id: number;
  matricula: string;
  nombres: string;
  apellidos: string;
  carrera_codigo: string | null;
  carrera_nombre: string | null;
  contacto: string | null;
  codigo_lector: string | null;
  origen: OrigenRegistro;
  verificado_externo: boolean;
  activo: boolean;
}

export interface EstudianteCreate {
  matricula: string;
  nombres: string;
  apellidos?: string;
  carrera_codigo?: string | null;
  carrera_nombre?: string | null;
  contacto?: string | null;
  codigo_lector?: string | null;
}

export interface EstudianteUpdate {
  nombres?: string;
  apellidos?: string;
  carrera_codigo?: string | null;
  carrera_nombre?: string | null;
  contacto?: string | null;
  activo?: boolean;
}

export interface CredencialCreate {
  codigo_lector: string;
  tipo?: TipoCredencial;
}

export interface BajaRequest {
  motivo: string;
}

export interface EstudianteExternoOut {
  matricula: string;
  nombres: string;
  licenciatura_codigo: string | null;
  tipo_persona: string;
  rfid?: string | null;
  carrera_nombre?: string | null;
  periodo_codigo?: string | null;
}

export interface RegistroEstudianteCreate extends EstudianteCreate {
  periodo_id: number;
  cafeteria_id: number;
  verificado_externo?: boolean;
}

export interface RegistroEstudianteOut {
  estudiante: EstudianteOut;
  beca: Beca | null;
  lista_espera_id: number | null;
  mensaje: string;
}

export interface FiltroEstudiantes {
  matricula?: string;
  nombres?: string;
  codigo_lector?: string;
  activo?: boolean;
}

export interface CredencialResuelta {
  estudiante_id: number;
  matricula: string;
  nombre_completo: string;
  codigo_lector: string;
  activo: boolean;
  beca_id: number | null;
  cafeteria_id: number | null;
  cafeteria_nombre: string | null;
  mensaje: string;
}

export interface ConsentimientoCreate {
  aceptado?: boolean;
  version_politica?: string;
}

export interface ConsentimientoOut {
  id: number;
  estudiante_id: number;
  aceptado: boolean;
  fecha_aceptacion: string | null;
  version_politica: string;
  creado_en: string;
}

// ---------- Cafeterías / periodos ----------
export interface Cafeteria {
  id: number;
  nombre: string;
  activa: boolean;
}

export type NombreServicio = 'desayuno' | 'comida';

export interface TipoServicioOut {
  id: number;
  nombre: NombreServicio;
  hora_inicio: string;
  hora_fin: string;
}

export interface Periodo {
  id: number;
  nombre: string;
  fecha_inicio: string;
  fecha_fin: string;
  max_faltas: number;
  umbral_alerta: number;
  activo: boolean;
  cerrado_en: string | null;
}

export interface PeriodoCreate {
  nombre: string;
  fecha_inicio: string;
  fecha_fin: string;
  max_faltas?: number;
  umbral_alerta?: number;
}

export interface Parcial {
  id: number;
  periodo_id: number;
  numero: number;
  fecha_inicio: string;
  fecha_fin: string;
}

export interface ParcialCreate {
  numero: number;
  fecha_inicio: string;
  fecha_fin: string;
}

export interface ParcialUpdate {
  numero?: number;
  fecha_inicio?: string;
  fecha_fin?: string;
}

export interface PeriodoUpdate {
  nombre?: string;
  fecha_inicio?: string;
  fecha_fin?: string;
  max_faltas?: number;
  umbral_alerta?: number;
}

export interface ResumenCierrePeriodo {
  periodo_id: number;
  periodo_nombre: string;
  becas_finalizadas: number;
  alertas_atendidas: number;
  lista_espera_descartada: number;
}

export interface ActivacionPeriodo {
  periodo: Periodo;
  cierre_anterior: ResumenCierrePeriodo | null;
}

export interface HorarioCafeteria {
  cafeteria_id: number;
  tipo_servicio_id: number;
  hora_inicio: string;
  hora_fin: string;
}

export interface DiaInhabil {
  id: number;
  periodo_id: number;
  fecha_inicio: string;
  fecha_fin: string;
  motivo: string | null;
}

export interface DiaInhabilCreate {
  periodo_id: number;
  fecha_inicio: string;
  fecha_fin: string;
  motivo?: string | null;
}

export interface PeriodoCafeteria {
  periodo_id: number;
  cafeteria_id: number;
  cupo: number;
}

// ---------- Becas ----------
export type EstatusBeca = 'activa' | 'pendiente_baja' | 'cancelada' | 'finalizada';

export interface Beca {
  id: number;
  estudiante_id: number;
  periodo_id: number;
  cafeteria_id: number;
  estatus: EstatusBeca;
  fecha_activacion: string | null;
  fecha_cancelacion: string | null;
  fecha_finalizacion: string | null;
  motivo: string | null;
}

export interface BecaCreate {
  estudiante_id: number;
  periodo_id: number;
  cafeteria_id: number;
  estatus?: EstatusBeca;
}

export interface BecaReasignarRequest {
  periodo_id: number;
  cafeteria_id: number;
}

/** Filtros de `GET /api/becas`. */
export interface FiltroBecas {
  estudiante_id?: number;
  periodo_id?: number;
  cafeteria_id?: number;
  estatus?: EstatusBeca;
}

// ---------- Faltas ----------
export interface FaltaOut {
  id: number;
  beca_id: number;
  tipo_servicio_id: number;
  fecha: string;
  anulada: boolean;
  justificada: boolean;
  permiso_id: number | null;
}

export interface FiltroFaltas {
  estudiante_id?: number;
  periodo_id?: number;
  fecha_desde?: string;
  fecha_hasta?: string;
}

// ---------- Permisos / justificaciones ----------
export type EstatusPermiso = 'pendiente' | 'autorizado' | 'rechazado';

export interface PermisoCreate {
  justificante_url?: string | null;
  motivo?: string | null;
}

export interface PermisoOut {
  id: number;
  beca_id: number;
  falta_id: number;
  estatus: EstatusPermiso;
  justificante_url: string | null;
  motivo: string | null;
  autorizado_por: number | null;
  autorizado_at: string | null;
}

// ---------- Lista de espera ----------
export type EstatusLista = 'esperando' | 'promovido' | 'descartado';

export interface ListaEspera {
  id: number;
  periodo_id: number;
  nombres: string;
  apellidos: string;
  matricula: string | null;
  contacto: string | null;
  posicion: number;
  estatus: EstatusLista;
}

export interface ListaEsperaCreate {
  periodo_id: number;
  nombres: string;
  apellidos?: string;
  matricula?: string | null;
  contacto?: string | null;
  posicion?: number;
}

export interface ListaEsperaUpdate {
  posicion?: number;
  estatus?: EstatusLista;
}

// ---------- Alertas ----------
export type TipoAlerta = 'riesgo' | 'baja';
export type EstatusAlerta = 'pendiente' | 'atendida';

export interface Alerta {
  id: number;
  beca_id: number;
  tipo: TipoAlerta;
  estatus: EstatusAlerta;
  creada_en: string;
  atendida_por: number | null;
  atendida_en: string | null;
}

// ---------- Auditoría ----------
export interface Auditoria {
  id: number;
  usuario_id: number | null;
  accion: string;
  entidad: string;
  entidad_id: number | null;
  detalle: Record<string, unknown>;
  creado_en: string;
}

export interface FiltroAuditoria {
  usuario_id?: number;
  entidad?: string;
  accion?: string;
  fecha_desde?: string;
  fecha_hasta?: string;
  limite?: number;
}

// ---------- Facial / asistencia ----------
export type ResultadoVerificacion = 'exitoso' | 'fallido' | 'no_encontrado' | 'duplicado';
export type MetodoIdentificacion = 'credencial' | 'matricula_manual' | 'rostro';
export type OrigenAsistencia = 'normal' | 'contingencia';

export interface Rostro {
  id: number;
  estudiante_id: number;
  version_modelo: string;
  calidad: number;
  creado_en: string;
}

export interface Asistencia {
  id: number;
  beca_id: number;
  cafeteria_id: number;
  tipo_servicio_id: number;
  fecha: string;
  fecha_hora: string;
  metodo_identificacion: MetodoIdentificacion;
  origen: OrigenAsistencia;
  motivo: string | null;
}

export interface IntentoVerificacion {
  id: number;
  estudiante_id: number | null;
  cafeteria_id: number;
  fecha_hora: string;
  resultado: ResultadoVerificacion;
  similitud: number | null;
  motivo: string | null;
}

export interface FiltroIntentos {
  estudiante_id?: number;
  cafeteria_id?: number;
  resultado?: ResultadoVerificacion;
  fecha_desde?: string;
  fecha_hasta?: string;
  limite?: number;
}

export interface RegistroAsistencia {
  estudiante_id: number;
  tipo_servicio_id: number;
  cafeteria_id?: number;
  metodo: MetodoIdentificacion;
  imagen?: Blob | null;
  codigo_lector?: string;
  matricula_manual?: string;
  motivo?: string;
}

export interface RegistroAsistenciaContingencia extends RegistroAsistencia {
  motivo: string;
}

// ---------- Errores API ----------
/**
 * Error uniforme de la capa de datos. Backend FastAPI usa `{ detail }`.
 * `detail` es siempre legible; `estructurado` conserva el objeto original
 * (por ejemplo `{ mensaje: 'Cupo lleno', lista_espera_id: 12 }` en un 409).
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
    readonly body?: unknown,
    readonly estructurado: unknown = null,
  ) {
    super(detail);
    this.name = 'ApiError';
  }
}
