import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Periodo, PeriodoCafeteria } from '@nucleo/dominio';
import { aApiError } from '@nucleo/datos/api-error';
import { PeriodosRepository } from './periodos.repository';

@Injectable()
export class HttpPeriodosRepository implements PeriodosRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/periodos`;

  async listar(activo?: boolean): Promise<Periodo[]> {
    const periodos = await this.req(this.http.get<Periodo[]>(this.base));
    return activo === undefined ? periodos : periodos.filter((p) => p.activo === activo);
  }

  async periodoActivo(): Promise<Periodo | null> {
    return (await this.listar(true))[0] ?? null;
  }

  async cafeterias(periodoId: number): Promise<PeriodoCafeteria[]> {
    return this.req(this.http.get<PeriodoCafeteria[]>(`${this.base}/${periodoId}/cafeterias`));
  }

  async actualizarCupo(
    periodoId: number,
    cafeteriaId: number,
    cupo: number,
  ): Promise<PeriodoCafeteria> {
    return this.req(
      this.http.patch<PeriodoCafeteria>(
        `${this.base}/${periodoId}/cafeterias/${cafeteriaId}/cupo`,
        { cupo },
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
