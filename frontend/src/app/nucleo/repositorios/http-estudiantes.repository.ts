import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  BajaRequest,
  ConsentimientoCreate,
  ConsentimientoOut,
  CredencialCreate,
  CredencialResuelta,
  EstudianteCreate,
  EstudianteExternoOut,
  EstudianteOut,
  EstudianteUpdate,
  FiltroEstudiantes,
  RegistroEstudianteCreate,
  RegistroEstudianteOut,
} from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { EstudiantesRepository } from './estudiantes.repository';

/** `EstudiantesRepository` contra `/api/estudiantes*`. */
@Injectable()
export class HttpEstudiantesRepository implements EstudiantesRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/estudiantes`;

  private params(filtros: FiltroEstudiantes = {}): HttpParams {
    let p = new HttpParams();
    if (filtros.matricula) p = p.set('matricula', filtros.matricula);
    if (filtros.nombres) p = p.set('nombres', filtros.nombres);
    if (filtros.codigo_lector) p = p.set('codigo_lector', filtros.codigo_lector);
    if (filtros.activo !== undefined) p = p.set('activo', String(filtros.activo));
    return p;
  }

  async listar(filtros: FiltroEstudiantes = {}): Promise<EstudianteOut[]> {
    return this.req(this.http.get<EstudianteOut[]>(this.base, { params: this.params(filtros) }));
  }
  async obtener(id: number): Promise<EstudianteOut> {
    return this.req(this.http.get<EstudianteOut>(`${this.base}/${id}`));
  }
  async crear(datos: EstudianteCreate): Promise<EstudianteOut> {
    return this.req(this.http.post<EstudianteOut>(this.base, datos));
  }
  async registrar(datos: RegistroEstudianteCreate): Promise<RegistroEstudianteOut> {
    return this.req(this.http.post<RegistroEstudianteOut>(`${this.base}/registro`, datos));
  }
  async actualizar(id: number, datos: EstudianteUpdate): Promise<EstudianteOut> {
    return this.req(this.http.patch<EstudianteOut>(`${this.base}/${id}`, datos));
  }
  async darBaja(id: number, datos: BajaRequest): Promise<EstudianteOut> {
    return this.req(this.http.post<EstudianteOut>(`${this.base}/${id}/baja`, datos));
  }
  async reactivar(id: number): Promise<EstudianteOut> {
    return this.req(this.http.post<EstudianteOut>(`${this.base}/${id}/reactivar`, {}));
  }
  async registrarCredencial(id: number, datos: CredencialCreate): Promise<EstudianteOut> {
    return this.req(this.http.post<EstudianteOut>(`${this.base}/${id}/credenciales`, datos));
  }
  async resolverCredencial(codigo: string, cafeteriaId?: number): Promise<CredencialResuelta> {
    let p = new HttpParams().set('codigo', codigo);
    if (cafeteriaId !== undefined) p = p.set('cafeteria_id', String(cafeteriaId));
    return this.req(
      this.http.get<CredencialResuelta>(`${this.base}/resolver-credencial`, { params: p }),
    );
  }
  async registrarConsentimiento(
    id: number,
    datos: ConsentimientoCreate,
  ): Promise<ConsentimientoOut> {
    return this.req(this.http.post<ConsentimientoOut>(`${this.base}/${id}/consentimiento`, datos));
  }
  async obtenerConsentimiento(id: number): Promise<ConsentimientoOut> {
    return this.req(this.http.get<ConsentimientoOut>(`${this.base}/${id}/consentimiento`));
  }
  async buscarExternos(
    filtros: {
      matricula?: string;
      nombres?: string;
      licenciatura_codigo?: string;
      periodo_codigo?: string;
      rfid?: string;
      limite?: number;
    } = {},
  ): Promise<EstudianteExternoOut[]> {
    let p = new HttpParams();
    if (filtros.matricula) p = p.set('matricula', filtros.matricula);
    if (filtros.nombres) p = p.set('nombres', filtros.nombres);
    if (filtros.licenciatura_codigo) p = p.set('licenciatura_codigo', filtros.licenciatura_codigo);
    if (filtros.periodo_codigo) p = p.set('periodo_codigo', filtros.periodo_codigo);
    if (filtros.rfid) p = p.set('rfid', filtros.rfid);
    if (filtros.limite) p = p.set('limite', String(Math.max(1, Math.min(filtros.limite, 200))));
    return this.req(this.http.get<EstudianteExternoOut[]>(`${this.base}/externos`, { params: p }));
  }
  async importar(matricula: string): Promise<EstudianteOut> {
    const p = new HttpParams().set('matricula', matricula);
    return this.req(this.http.post<EstudianteOut>(`${this.base}/importar`, {}, { params: p }));
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
