import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Alerta, EstatusAlerta } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { AlertasRepository } from './alertas.repository';

@Injectable()
export class HttpAlertasRepository implements AlertasRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/alertas`;

  async listar(estatus?: EstatusAlerta): Promise<Alerta[]> {
    let p = new HttpParams();
    if (estatus) p = p.set('estatus', estatus);
    return this.req(this.http.get<Alerta[]>(this.base, { params: p }));
  }

  async marcarAtendida(id: number): Promise<Alerta> {
    return this.req(this.http.post<Alerta>(`${this.base}/${id}/atender`, {}));
  }

  async confirmarBaja(id: number, motivo: string): Promise<Alerta> {
    return this.req(this.http.post<Alerta>(`${this.base}/${id}/confirmar-baja`, { motivo }));
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
