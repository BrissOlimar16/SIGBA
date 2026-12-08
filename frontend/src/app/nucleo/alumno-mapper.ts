import { EstudianteOut } from './dominio';
import { AlumnoVista } from './modelos';

export function inicialesDe(nombres: string, apellidos: string): string {
  const n = nombres.trim().split(/\s+/).filter(Boolean);
  const a = apellidos.trim().split(/\s+/).filter(Boolean);
  const first = n[0]?.[0] ?? '';
  const second = a[0]?.[0] ?? n[1]?.[0] ?? '';
  if (first && second) return (first + second).toUpperCase();
  if (n[0]) return n[0].slice(0, 2).toUpperCase();
  if (a[0]) return a[0].slice(0, 2).toUpperCase();
  return '';
}

/**
 * `EstudianteOut` → `AlumnoVista`. `faltas`,`rostro`,`cafeteria` NO vienen en
 * `EstudianteOut`; honestos por defecto. `faltas` se podrá combinar luego con
 * `FaltasRepository`. `estado` deriva de `activo`.
 */
export function aAlumnoVista(
  e: EstudianteOut,
  extra: { faltas?: number; rostro?: boolean; cafeteria?: string } = {},
): AlumnoVista {
  return {
    id: e.id,
    matricula: e.matricula,
    codigoLector: e.codigo_lector,
    nombre: `${e.nombres} ${e.apellidos}`.trim(),
    iniciales: inicialesDe(e.nombres, e.apellidos),
    carrera: e.carrera_nombre ?? e.carrera_codigo ?? '—',
    cafeteria: extra.cafeteria ?? '—',
    estado: e.activo ? 'Activa' : 'Suspendida',
    faltas: extra.faltas ?? 0,
    rostro: extra.rostro ?? false,
    origen: e.origen,
    verificadoExterno: e.verificado_externo,
    activo: e.activo,
  };
}
