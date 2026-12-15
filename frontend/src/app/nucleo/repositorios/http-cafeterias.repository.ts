import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Cafeteria, HorarioCafeteria } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { CafeteriasRepository } from './cafeterias.repository';

@Injectable()
export class HttpCafeteriasRepository implements CafeteriasRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/cafeterias`;

  async listar(activa?: boolean): Promise<Cafeteria[]> {
    const cafeterias = await this.req(this.http.get<Cafeteria[]>(this.base));
    return activa === undefined ? cafeterias : cafeterias.filter((c) => c.activa === activa);
  }

  async horarios(cafeteriaId: number): Promise<HorarioCafeteria[]> {
    return this.req(
      this.http.get<HorarioCafeteria[]>(`${this.base}/${cafeteriaId}/horarios`),
    );
  }

  async actualizarHorario(
    cafeteriaId: number,
    tipoServicioId: number,
    datos: Pick<HorarioCafeteria, 'hora_inicio' | 'hora_fin'>,
  ): Promise<HorarioCafeteria> {
    return this.req(
      this.http.patch<HorarioCafeteria>(
        `${this.base}/${cafeteriaId}/horarios/${tipoServicioId}`,
        datos,
      ),
    );
  }

  private async req<T>(o$: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(o$);
    } catch (e: unknown) {
      throw aApiError(e);
    }
  }
}
