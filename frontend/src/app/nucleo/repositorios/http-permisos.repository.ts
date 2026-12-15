import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EstatusPermiso, PermisoCreate, PermisoOut } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { PermisosRepository } from './permisos.repository';

@Injectable()
export class HttpPermisosRepository implements PermisosRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/permisos`;

  async listar(estatus?: EstatusPermiso): Promise<PermisoOut[]> {
    let p = new HttpParams();
    if (estatus) p = p.set('estatus', estatus);
    return this.req(this.http.get<PermisoOut[]>(this.base, { params: p }));
  }

  async crear(faltaId: number, datos: PermisoCreate): Promise<PermisoOut> {
    const p = new HttpParams().set('falta_id', String(faltaId));
    return this.req(this.http.post<PermisoOut>(this.base, datos, { params: p }));
  }

  async autorizar(id: number): Promise<PermisoOut> {
    return this.req(this.http.post<PermisoOut>(`${this.base}/${id}/autorizar`, {}));
  }

  async rechazar(id: number): Promise<PermisoOut> {
    return this.req(this.http.post<PermisoOut>(`${this.base}/${id}/rechazar`, {}));
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
