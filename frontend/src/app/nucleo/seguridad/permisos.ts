import { Rol } from '@nucleo/dominio';

/**
 * Matriz única de acceso por rol. La usa el menú, las rutas y los guards para
 * que no haya dos fuentes de verdad. `cafeteria` solo opera en `/terminal`.
 */

/** Rutas que no requieren sesión. Siguen accesibles con cualquier rol. */
export const RUTAS_PUBLICAS = ['/login', '/terminal'] as const;

const RUTAS_ADMIN: readonly string[] = [
  '/admin/inicio',
  '/admin/alumnos',
  '/admin/becas',
  '/admin/enrolamiento',
  '/admin/lista-espera',
  '/admin/bajas-alertas',
  '/admin/casos',
  '/admin/justificaciones',
  '/admin/calendario',
  '/admin/periodos',
  '/admin/reportes',
  '/admin/usuarios',
  '/admin/configuracion',
  '/admin/bitacora',
];

export const RUTAS_POR_ROL: Record<Rol, readonly string[]> = {
  superadmin: RUTAS_ADMIN,
  admin: RUTAS_ADMIN.filter(
    (ruta) => !['/admin/usuarios', '/admin/configuracion', '/admin/bitacora'].includes(ruta),
  ),
  cafeteria: [],
};

export function rutasPermitidas(rol: Rol | null): readonly string[] {
  return rol && rol in RUTAS_POR_ROL ? RUTAS_POR_ROL[rol] : [];
}

/** Roles con acceso a una ruta base; se usa para `data.roles` en el router. */
export function rolesDeRuta(ruta: string): Rol[] {
  return (Object.keys(RUTAS_POR_ROL) as Rol[]).filter((rol) =>
    rutasPermitidas(rol).includes(normalizar(ruta)),
  );
}

export function puedeAcceder(rol: Rol | null, url: string): boolean {
  return rutasPermitidas(rol).some((permitida) => coincide(url, permitida));
}

/** Destino seguro tras login o tras un acceso denegado. */
export function rutaInicialParaRol(rol: Rol | null): string {
  switch (rol) {
    case 'superadmin':
    case 'admin':
      return '/admin/inicio';
    case 'cafeteria':
      return '/terminal';
    default:
      return '/login';
  }
}

function normalizar(url: string): string {
  const sinParametros = url.split(/[?#]/, 1)[0] ?? '';
  const segmentos = sinParametros.split('/').filter(Boolean);
  return `/${segmentos.join('/')}`;
}

/** Compara por segmentos: `/admin/alumnos2` no hereda de `/admin/alumnos`. */
function coincide(url: string, permitida: string): boolean {
  const actual = normalizar(url);
  const base = normalizar(permitida);
  return actual === base || actual.startsWith(`${base}/`);
}
