import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiError, MensajeOut, ResultadoVerificacion, Rostro } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { agregarImagen } from '@nucleo/multipart';
import {
  FacialRepository,
  RegistroFacialRequest,
  ValidacionFacialRequest,
} from './facial.repository';

const RESULTADOS: ResultadoVerificacion[] = ['exitoso', 'fallido', 'no_encontrado', 'duplicado'];

type VerificacionOut = {
  resultado?: ResultadoVerificacion;
  estatus?: ResultadoVerificacion;
  coincidencia?: boolean;
  coincidente?: boolean;
};

type InscripcionOut = Rostro[] | { rostros?: Rostro[] };
type EnrollOut = {
  estudiante_id?: number;
  registros?: number;
  version_modelo?: string;
  calidad?: number;
  mensaje?: string;
};

@Injectable()
export class HttpFacialRepository implements FacialRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/facial`;

  async validar(datos: ValidacionFacialRequest): Promise<ResultadoVerificacion> {
    if (datos.estudiante_id === undefined)
      throw new ApiError(422, 'Identificador de estudiante requerido');
    const form = new FormData();
    form.append('estudiante_id', String(datos.estudiante_id));
    agregarImagen(form, 'imagen', datos.fotograma, 'verificacion.jpg');
    try {
      const out = await this.req(this.http.post<VerificacionOut>(`${this.base}/verify`, form));
      if (out?.resultado && RESULTADOS.includes(out.resultado)) return out.resultado;
      if (out?.estatus && RESULTADOS.includes(out.estatus)) return out.estatus;
      if (out?.coincidencia === true || out?.coincidente === true) return 'exitoso';
      return 'fallido';
    } catch (e: unknown) {
      const error = aApiError(e);
      if (error.status === 404) return 'no_encontrado';
      if (error.status === 409) return 'duplicado';
      throw error;
    }
  }

  async registrar(datos: RegistroFacialRequest): Promise<Rostro[]> {
    if (!datos.consentimiento) throw new ApiError(403, 'Consentimiento requerido');
    if (datos.fotogramas.length < 3 || datos.fotogramas.length > 5)
      throw new ApiError(422, 'Se requieren entre 3 y 5 fotografías');
    if (datos.estudiante_id === undefined)
      throw new ApiError(422, 'Identificador de estudiante requerido');

    const form = new FormData();
    form.append('estudiante_id', String(datos.estudiante_id));
    datos.fotogramas.forEach((fotograma, indice) =>
      agregarImagen(form, 'imagenes', fotograma, `foto-${indice + 1}.jpg`),
    );
    const out = await this.req(
      this.http.post<InscripcionOut | EnrollOut>(`${this.base}/enroll`, form),
    );
    if (Array.isArray(out)) return out;
    if (out && 'registros' in out) {
      const estudianteId = out.estudiante_id ?? 0;
      return [
        {
          id: estudianteId,
          estudiante_id: estudianteId,
          version_modelo: out.version_modelo ?? 'desconocido',
          calidad: out.calidad ?? 0,
          creado_en: new Date().toISOString(),
        },
      ];
    }
    if (out && 'rostros' in out) return out.rostros ?? [];
    return [];
  }

  async borrarRostros(estudianteId: number): Promise<MensajeOut> {
    const out = await this.req(
      this.http.delete<MensajeOut | string>(`${this.base}/rostros/${estudianteId}`),
    );
    return typeof out === 'string' ? { mensaje: out } : (out ?? { mensaje: 'Rostros eliminados' });
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
