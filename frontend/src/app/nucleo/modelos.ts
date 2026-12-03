export type NombreIcono =
  | 'panel'
  | 'alumnos'
  | 'rostro'
  | 'espera'
  | 'alerta'
  | 'casos'
  | 'justificaciones'
  | 'calendario'
  | 'periodos'
  | 'reportes'
  | 'usuarios'
  | 'configuracion'
  | 'bitacora'
  | 'utensilios'
  | 'credencial'
  | 'buscar'
  | 'wifi'
  | 'sin-wifi'
  | 'campana'
  | 'correcto'
  | 'incorrecto'
  | 'informacion'
  | 'reloj'
  | 'izquierda'
  | 'derecha'
  | 'abajo'
  | 'menu'
  | 'cerrar'
  | 'salir'
  | 'mas'
  | 'subir'
  | 'descargar'
  | 'filtro'
  | 'filtros'
  | 'opciones'
  | 'camara'
  | 'repetir'
  | 'editar'
  | 'edificio'
  | 'flecha-derecha'
  | 'ajustes'
  | 'ojo'
  | 'escudo'
  | 'actividad'
  | 'abajo-flecha'
  | 'tabla'
  | 'guardar'
  | 'pausa'
  | 'circulo';

export interface EnlaceNavegacion {
  etiqueta: string;
  ruta: string;
  icono: NombreIcono;
  insignia?: string;
}

/**
 * Modelo de VISTA para listas/fichas de alumno. Derivado de `EstudianteOut`
 * (`nucleo/dominio.ts`); `faltas`, `rostro` y `cafeteria` NO vienen en
 * `EstudianteOut` y hoy se rellenan con valores honestos (0/false/'—') o se
 * cargan por repositorios separados. No es un tipo de backend.
 */
export interface AlumnoVista {
  id: number;
  matricula: string;
  codigoLector: string | null;
  nombre: string;
  iniciales: string;
  carrera: string;
  cafeteria: string;
  estado: string;
  faltas: number;
  rostro: boolean;
  origen: string;
  verificadoExterno: boolean;
  activo: boolean;
}

export interface TablaMaqueta {
  titulo: string;
  descripcion: string;
  columnas: string[];
  filas: string[][];
  icono: NombreIcono;
  accion: string;
}

export interface MetricaMaqueta {
  etiqueta: string;
  valor: string;
  detalle: string;
  icono: NombreIcono;
  tono: 'azul' | 'verde' | 'ambar' | 'rojo';
  tendencia?: string;
}

export interface EstadoTerminal {
  clave: 'espera' | 'aprobado' | 'aviso' | 'rechazo' | 'sin-conexion';
  fondo: string;
  icono: NombreIcono;
  titulo: string;
  mensaje: string;
  detalle: string;
}
