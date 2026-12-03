import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FaltaOut, FiltroFaltas } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { FaltasRepository } from './faltas.repository';

@Injectable()
export class HttpFaltasRepository implements FaltasRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/faltas`;

  async listar(filtros: FiltroFaltas = {}): Promise<FaltaOut[]> {
    let p = new HttpParams();
    if (filtros.estudiante_id !== undefined)
      p = p.set('estudiante_id', String(filtros.estudiante_id));
    if (filtros.periodo_id !== undefined) p = p.set('periodo_id', String(filtros.periodo_id));
    if (filtros.fecha_desde) p = p.set('fecha_desde', filtros.fecha_desde);
    if (filtros.fecha_hasta) p = p.set('fecha_hasta', filtros.fecha_hasta);
    return this.req(this.http.get<FaltaOut[]>(this.base, { params: p }));
  }

  async anular(id: number, motivo: string): Promise<FaltaOut> {
    const p = new HttpParams().set('motivo', motivo);
    return this.req(this.http.post<FaltaOut>(`${this.base}/${id}/anular`, {}, { params: p }));
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
