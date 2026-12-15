import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Auditoria, FiltroAuditoria } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { AuditoriaRepository } from './auditoria.repository';

@Injectable()
export class HttpAuditoriaRepository implements AuditoriaRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/auditoria`;

  async listar(filtros: FiltroAuditoria = {}): Promise<Auditoria[]> {
    let p = new HttpParams();
    if (filtros.usuario_id !== undefined)
      p = p.set('usuario_id', String(filtros.usuario_id));
    if (filtros.entidad) p = p.set('entidad', filtros.entidad);
    if (filtros.accion) p = p.set('accion', filtros.accion);
    if (filtros.fecha_desde) p = p.set('fecha_desde', filtros.fecha_desde);
    if (filtros.fecha_hasta) p = p.set('fecha_hasta', filtros.fecha_hasta);
    if (filtros.limite !== undefined) p = p.set('limite', String(filtros.limite));
    return this.req(this.http.get<Auditoria[]>(this.base, { params: p }));
  }

  async listarPorEntidad(entidad?: string): Promise<Auditoria[]> {
    return this.listar(entidad ? { entidad } : {});
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
