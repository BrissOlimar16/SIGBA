import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FiltroIntentos, IntentoVerificacion } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { IntentosRepository } from './intentos.repository';

@Injectable()
export class HttpIntentosRepository implements IntentosRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/asistencia/intentos`;

  async listar(filtros: FiltroIntentos = {}): Promise<IntentoVerificacion[]> {
    let p = new HttpParams();
    if (filtros.estudiante_id !== undefined)
      p = p.set('estudiante_id', String(filtros.estudiante_id));
    if (filtros.cafeteria_id !== undefined)
      p = p.set('cafeteria_id', String(filtros.cafeteria_id));
    if (filtros.resultado) p = p.set('resultado', filtros.resultado);
    if (filtros.fecha_desde) p = p.set('fecha_desde', filtros.fecha_desde);
    if (filtros.fecha_hasta) p = p.set('fecha_hasta', filtros.fecha_hasta);
    if (filtros.limite !== undefined) p = p.set('limite', String(filtros.limite));
    return this.req(this.http.get<IntentoVerificacion[]>(this.base, { params: p }));
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
