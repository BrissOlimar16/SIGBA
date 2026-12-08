import { InjectionToken } from '@angular/core';
import { TipoServicioOut } from '@nucleo/dominio';

/** `tipos_servicio` seed desayuno 07:30-12:00, comida 13:00-15:30; API pendiente. */
export interface TiposServicioRepository {
  listar(): Promise<TipoServicioOut[]>;
}
export const TIPOS_SERVICIO_REPOSITORY = new InjectionToken<TiposServicioRepository>(
  'TIPOS_SERVICIO_REPOSITORY',
);
