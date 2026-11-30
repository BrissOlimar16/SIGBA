import { InjectionToken } from '@angular/core';
import { Periodo } from '@nucleo/dominio';

/** Tabla `periodos` existe; API pendiente. */
export interface PeriodosRepository {
  listar(activo?: boolean): Promise<Periodo[]>;
  periodoActivo(): Promise<Periodo | null>;
}
export const PERIODOS_REPOSITORY = new InjectionToken<PeriodosRepository>('PERIODOS_REPOSITORY');
