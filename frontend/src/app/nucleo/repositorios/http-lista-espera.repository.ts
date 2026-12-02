import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EstatusLista, ListaEspera, ListaEsperaCreate } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { ListaEsperaRepository } from './lista-espera.repository';

@Injectable()
export class HttpListaEsperaRepository implements ListaEsperaRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/lista-espera`;

  async listar(periodoId?: number, estatus?: EstatusLista): Promise<ListaEspera[]> {
    let p = new HttpParams();
    if (periodoId !== undefined) p = p.set('periodo_id', String(periodoId));
    if (estatus) p = p.set('estatus', estatus);
    return this.req(this.http.get<ListaEspera[]>(this.base, { params: p }));
  }

  async crear(datos: ListaEsperaCreate): Promise<ListaEspera> {
    return this.req(this.http.post<ListaEspera>(this.base, datos));
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
