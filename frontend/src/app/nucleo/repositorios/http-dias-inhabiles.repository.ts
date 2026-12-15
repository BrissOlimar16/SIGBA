import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DiaInhabil, DiaInhabilCreate } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { DiasInhabilesRepository } from './dias-inhabiles.repository';

@Injectable()
export class HttpDiasInhabilesRepository implements DiasInhabilesRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/dias-inhabiles`;

  async listar(periodoId?: number): Promise<DiaInhabil[]> {
    let p = new HttpParams();
    if (periodoId !== undefined) p = p.set('periodo_id', String(periodoId));
    return this.req(this.http.get<DiaInhabil[]>(this.base, { params: p }));
  }

  async crear(datos: DiaInhabilCreate): Promise<DiaInhabil> {
    return this.req(this.http.post<DiaInhabil>(this.base, datos));
  }

  async eliminar(id: number): Promise<void> {
    try {
      await firstValueFrom(this.http.delete(`${this.base}/${id}`));
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
