import { InjectionToken } from '@angular/core';
import { Cafeteria } from '@nucleo/dominio';

/** `Cafeteria 1`,`Cafeteria 2` seed; API pendiente. */
export interface CafeteriasRepository {
  listar(activa?: boolean): Promise<Cafeteria[]>;
}
export const CAFETERIAS_REPOSITORY = new InjectionToken<CafeteriasRepository>(
  'CAFETERIAS_REPOSITORY',
);
