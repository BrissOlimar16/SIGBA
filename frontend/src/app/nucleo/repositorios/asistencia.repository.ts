import { InjectionToken } from '@angular/core';
import { Asistencia } from '@nucleo/dominio';

/** `asistencias`; API pendiente. No usar en Fase 1-3. */
export interface AsistenciaRepository {
  listar(filtros?: { cafeteria_id?: number; fecha?: string }): Promise<Asistencia[]>;
}
export const ASISTENCIA_REPOSITORY = new InjectionToken<AsistenciaRepository>(
  'ASISTENCIA_REPOSITORY',
);
