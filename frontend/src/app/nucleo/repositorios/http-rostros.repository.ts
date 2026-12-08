import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Rostro } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { RostrosRepository } from './rostros.repository';

/** `GET /api/facial/rostros/{estudiante_id}`. */
@Injectable()
export class HttpRostrosRepository implements RostrosRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/facial/rostros`;

  async porEstudiante(estudianteId: number): Promise<Rostro[]> {
    try {
      return await firstValueFrom(this.http.get<Rostro[]>(`${this.base}/${estudianteId}`));
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
