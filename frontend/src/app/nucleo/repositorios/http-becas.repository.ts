import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Beca, BecaCreate, EstatusBeca, FiltroBecas } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { BecasRepository } from './becas.repository';

@Injectable()
export class HttpBecasRepository implements BecasRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/becas`;

  async listar(filtros: FiltroBecas | EstatusBeca = {}): Promise<Beca[]> {
    const opciones: FiltroBecas = typeof filtros === 'string' ? { estatus: filtros } : filtros;
    let p = new HttpParams();
    if (opciones.periodo_id !== undefined) p = p.set('periodo_id', String(opciones.periodo_id));
    if (opciones.cafeteria_id !== undefined)
      p = p.set('cafeteria_id', String(opciones.cafeteria_id));
    if (opciones.estatus) p = p.set('estatus', opciones.estatus);
    return this.req(this.http.get<Beca[]>(this.base, { params: p }));
  }

  async porEstudiante(estudianteId: number): Promise<Beca[]> {
    return (await this.listar()).filter((b) => b.estudiante_id === estudianteId);
  }

  async crear(datos: BecaCreate): Promise<Beca> {
    return this.req(this.http.post<Beca>(this.base, datos));
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
