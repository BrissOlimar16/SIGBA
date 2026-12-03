/** Turnos del comedor. Coinciden con los ids sembrados en `tipos_servicio`. */
export type Turno = 1 | 2;

export const DESAYUNO: Turno = 1;
export const COMIDA: Turno = 2;

/** Minutos desde medianoche para una hora `HH:MM`. */
export function minutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/**
 * Turno inicial según la hora local. Desayuno 07:30–12:00, comida 13:00–15:30.
 * Fuera de esos rangos se elige el turno más cercano (antes de las 13:00,
 * desayuno; después, comida).
 */
export function detectarTurno(ahora: Date = new Date()): Turno {
  const actual = ahora.getHours() * 60 + ahora.getMinutes();
  const inicioDesayuno = minutos('07:30');
  const finDesayuno = minutos('12:00');
  const inicioComida = minutos('13:00');
  const finComida = minutos('15:30');

  if (actual >= inicioDesayuno && actual < finDesayuno) return DESAYUNO;
  if (actual >= inicioComida && actual < finComida) return COMIDA;
  return actual < inicioComida ? DESAYUNO : COMIDA;
}

export function nombreTurno(turno: Turno): 'desayuno' | 'comida' {
  return turno === DESAYUNO ? 'desayuno' : 'comida';
}
