import { InjectionToken } from '@angular/core';
import { Rostro } from '@nucleo/dominio';

/** `rostros` bytea; facial API pendiente (módulo vacío en backend). */
export interface RostrosRepository {
  porEstudiante(estudianteId: number): Promise<Rostro[]>;
}
export const ROSTROS_REPOSITORY = new InjectionToken<RostrosRepository>('ROSTROS_REPOSITORY');
