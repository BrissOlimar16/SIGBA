import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Asistencia, RegistroAsistencia, RegistroAsistenciaContingencia } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { agregarImagen } from '@nucleo/multipart';
import { AsistenciaRepository } from './asistencia.repository';

@Injectable()
export class HttpAsistenciaRepository implements AsistenciaRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/asistencia`;

  async listar(filtros: { cafeteria_id?: number; fecha?: string } = {}): Promise<Asistencia[]> {
    let params = new HttpParams();
    if (filtros.cafeteria_id !== undefined)
      params = params.set('cafeteria_id', String(filtros.cafeteria_id));
    if (filtros.fecha) params = params.set('fecha', filtros.fecha);
    return this.req(this.http.get<Asistencia[]>(this.base, { params }));
  }

  async registrar(datos: RegistroAsistencia): Promise<Asistencia> {
    return this.req(this.http.post<Asistencia>(`${this.base}/registrar`, this.form(datos)));
  }

  async contingencia(datos: RegistroAsistenciaContingencia): Promise<Asistencia> {
    return this.req(this.http.post<Asistencia>(`${this.base}/contingencia`, this.form(datos)));
  }

  private form(datos: RegistroAsistencia): FormData {
    const form = new FormData();
    form.append('estudiante_id', String(datos.estudiante_id));
    form.append('tipo_servicio_id', String(datos.tipo_servicio_id));
    if (datos.cafeteria_id !== undefined) form.append('cafeteria_id', String(datos.cafeteria_id));
    form.append('metodo', datos.metodo);
    if (datos.codigo_lector) form.append('codigo_lector', datos.codigo_lector);
    if (datos.matricula_manual) form.append('matricula_manual', datos.matricula_manual);
    if (datos.motivo) form.append('motivo', datos.motivo);
    agregarImagen(form, 'imagen', datos.imagen);
    return form;
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
