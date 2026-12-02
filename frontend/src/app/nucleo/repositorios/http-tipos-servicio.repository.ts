import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TipoServicioOut } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { TiposServicioRepository } from './tipos-servicio.repository';

@Injectable()
export class HttpTiposServicioRepository implements TiposServicioRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/tipos-servicio`;

  async listar(): Promise<TipoServicioOut[]> {
    return this.req(this.http.get<TipoServicioOut[]>(this.base));
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
