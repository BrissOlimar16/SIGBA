import { InjectionToken } from '@angular/core';
import { EstatusLista, ListaEspera, ListaEsperaCreate } from '@nucleo/dominio';

/** `GET/POST /api/lista-espera`. */
export interface ListaEsperaRepository {
  listar(periodoId?: number, estatus?: EstatusLista): Promise<ListaEspera[]>;
  crear(datos: ListaEsperaCreate): Promise<ListaEspera>;
}
export const LISTA_ESPERA_REPOSITORY = new InjectionToken<ListaEsperaRepository>(
  'LISTA_ESPERA_REPOSITORY',
);
