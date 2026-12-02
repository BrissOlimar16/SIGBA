import { InjectionToken } from '@angular/core';
import { EstatusLista, ListaEspera, ListaEsperaCreate, ListaEsperaUpdate } from '@nucleo/dominio';

/** `GET/POST/PATCH /api/lista-espera`. */
export interface ListaEsperaRepository {
  listar(periodoId?: number, estatus?: EstatusLista): Promise<ListaEspera[]>;
  crear(datos: ListaEsperaCreate): Promise<ListaEspera>;
  actualizar(id: number, datos: ListaEsperaUpdate): Promise<ListaEspera>;
}
export const LISTA_ESPERA_REPOSITORY = new InjectionToken<ListaEsperaRepository>(
  'LISTA_ESPERA_REPOSITORY',
);
