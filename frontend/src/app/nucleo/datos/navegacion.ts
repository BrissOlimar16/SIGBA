import { Rol } from '@nucleo/dominio';
import { MENSAJES } from '@nucleo/mensajes.es';
import { EnlaceNavegacion } from '@nucleo/modelos';
import { rutasPermitidas } from '@nucleo/seguridad';

/**
 * Navegación del shell. Las `insignia` con números fijos se retiran por ser
 * datos mock; se rellenan luego desde `AlertasRepository`/`PermisosRepository`.
 */
export const NAVEGACION: EnlaceNavegacion[] = [
  { etiqueta: MENSAJES.navegacion[0], ruta: '/admin/inicio', icono: 'panel' },
  { etiqueta: MENSAJES.navegacion[1], ruta: '/admin/alumnos', icono: 'alumnos' },
  { etiqueta: MENSAJES.navegacion[2], ruta: '/admin/becas', icono: 'credencial' },
  { etiqueta: MENSAJES.navegacion[3], ruta: '/admin/enrolamiento', icono: 'rostro' },
  { etiqueta: MENSAJES.navegacion[4], ruta: '/admin/lista-espera', icono: 'espera' },
  { etiqueta: MENSAJES.navegacion[5], ruta: '/admin/bajas-alertas', icono: 'alerta' },
  { etiqueta: MENSAJES.navegacion[6], ruta: '/admin/casos', icono: 'casos' },
  { etiqueta: MENSAJES.navegacion[7], ruta: '/admin/justificaciones', icono: 'justificaciones' },
  { etiqueta: MENSAJES.navegacion[8], ruta: '/admin/calendario', icono: 'calendario' },
  { etiqueta: MENSAJES.navegacion[9], ruta: '/admin/periodos', icono: 'periodos' },
  { etiqueta: MENSAJES.navegacion[10], ruta: '/admin/reportes', icono: 'reportes' },
  { etiqueta: MENSAJES.navegacion[11], ruta: '/admin/usuarios', icono: 'usuarios' },
  { etiqueta: MENSAJES.navegacion[12], ruta: '/admin/configuracion', icono: 'configuracion' },
  { etiqueta: MENSAJES.navegacion[13], ruta: '/admin/bitacora', icono: 'bitacora' },
];

/**
 * Con `aplicarPermisos=false` (maqueta, `AuthService.enabled=false`) se muestra
 * el menú completo como hasta ahora. En modo autenticado se filtra por rol.
 */
export function navegacionVisible(rol: Rol | null, aplicarPermisos: boolean): EnlaceNavegacion[] {
  if (!aplicarPermisos) return NAVEGACION;
  const permitidas = rutasPermitidas(rol);
  return NAVEGACION.filter((enlace) => permitidas.includes(enlace.ruta));
}
