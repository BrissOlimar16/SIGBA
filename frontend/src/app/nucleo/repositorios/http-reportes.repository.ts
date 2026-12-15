import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { aApiError } from '@nucleo/datos/api-error';
import { FiltroReporte, ReportesRepository } from './reportes.repository';

@Injectable()
export class HttpReportesRepository implements ReportesRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/reportes`;

  async descargarPdf(periodoId: number, filtros: FiltroReporte = {}): Promise<Blob> {
    let p = new HttpParams();
    if (filtros.cafeteria_id !== undefined)
      p = p.set('cafeteria_id', String(filtros.cafeteria_id));
    if (filtros.parcial_id !== undefined)
      p = p.set('parcial_id', String(filtros.parcial_id));
    try {
      return await firstValueFrom(
        this.http.get(`${this.base}/periodos/${periodoId}/pdf`, {
          params: p,
          responseType: 'blob',
        }),
      );
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
