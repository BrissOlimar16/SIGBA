import { InjectionToken } from '@angular/core';
import { EstatusLista, ListaEspera } from '@nucleo/dominio';

/** Tabla `lista_espera` existe; API pendiente. */
export interface ListaEsperaRepository {
  listar(periodoId?: number, estatus?: EstatusLista): Promise<ListaEspera[]>;
}
export const LISTA_ESPERA_REPOSITORY = new InjectionToken<ListaEsperaRepository>(
  'LISTA_ESPERA_REPOSITORY',
);
