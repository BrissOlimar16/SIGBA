import { InjectionToken } from '@angular/core';
import { Beca, EstatusBeca } from '@nucleo/dominio';

/** Tabla `becas`; API pendiente. */
export interface BecasRepository {
  listar(estatus?: EstatusBeca): Promise<Beca[]>;
  porEstudiante(estudianteId: number): Promise<Beca[]>;
}
export const BECAS_REPOSITORY = new InjectionToken<BecasRepository>('BECAS_REPOSITORY');
