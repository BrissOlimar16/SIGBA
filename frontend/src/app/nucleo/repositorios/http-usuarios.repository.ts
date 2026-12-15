import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { UsuarioCreate, UsuarioOut, UsuarioUpdate, Rol } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { UsuariosRepository } from './usuarios.repository';

@Injectable()
export class HttpUsuariosRepository implements UsuariosRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/usuarios`;

  async listar(rol?: Rol): Promise<UsuarioOut[]> {
    let p = new HttpParams();
    if (rol) p = p.set('rol', rol);
    return this.req(this.http.get<UsuarioOut[]>(this.base, { params: p }));
  }

  async obtener(id: number): Promise<UsuarioOut> {
    return this.req(this.http.get<UsuarioOut>(`${this.base}/${id}`));
  }

  async crear(datos: UsuarioCreate): Promise<UsuarioOut> {
    return this.req(this.http.post<UsuarioOut>(this.base, datos));
  }

  async actualizar(id: number, datos: UsuarioUpdate): Promise<UsuarioOut> {
    return this.req(this.http.patch<UsuarioOut>(`${this.base}/${id}`, datos));
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
