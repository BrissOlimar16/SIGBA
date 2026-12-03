import { TablaMaqueta } from '@nucleo/modelos';

/**
 * Metadatos de las pantallas que aún no tienen endpoint en el backend.
 * No incluyen filas de ejemplo: la vista solo muestra el aviso de pendiente.
 */
export const PAGINAS_GENERICAS: Record<string, TablaMaqueta> = {
  'Bajas y alertas': {
    titulo: 'Bajas y alertas',
    descripcion: 'Atiende alumnos en riesgo y revisa las bajas pendientes de confirmación.',
    columnas: [],
    filas: [],
    icono: 'alerta',
    accion: '',
  },
  Casos: {
    titulo: 'Casos de atención',
    descripcion: 'Alumnos que no pudieron completar su acceso al comedor.',
    columnas: [],
    filas: [],
    icono: 'casos',
    accion: '',
  },
  Usuarios: {
    titulo: 'Usuarios del sistema',
    descripcion: 'Administra cuentas y permisos de acceso a SIGBA.',
    columnas: [],
    filas: [],
    icono: 'usuarios',
    accion: '',
  },
  Bitácora: {
    titulo: 'Bitácora de auditoría',
    descripcion: 'Registro de acciones realizadas por los usuarios del sistema.',
    columnas: [],
    filas: [],
    icono: 'bitacora',
    accion: '',
  },
};
