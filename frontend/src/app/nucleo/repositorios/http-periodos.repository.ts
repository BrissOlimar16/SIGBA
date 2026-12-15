import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ActivacionPeriodo,
  Parcial,
  ParcialCreate,
  ParcialUpdate,
  Periodo,
  PeriodoCafeteria,
  PeriodoCreate,
  PeriodoUpdate,
  ResumenCierrePeriodo,
} from '@nucleo/dominio';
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

  async crear(datos: PeriodoCreate): Promise<Periodo> {
    return this.req(this.http.post<Periodo>(this.base, datos));
  }

  async actualizar(periodoId: number, datos: PeriodoUpdate): Promise<Periodo> {
    return this.req(this.http.patch<Periodo>(`${this.base}/${periodoId}`, datos));
  }

  async activar(periodoId: number): Promise<ActivacionPeriodo> {
    return this.req(this.http.post<ActivacionPeriodo>(`${this.base}/${periodoId}/activar`, {}));
  }

  async cerrar(periodoId: number, motivo?: string | null): Promise<ResumenCierrePeriodo> {
    return this.req(
      this.http.post<ResumenCierrePeriodo>(`${this.base}/${periodoId}/cerrar`, { motivo: motivo ?? null }),
    );
  }

  async parciales(periodoId: number): Promise<Parcial[]> {
    return this.req(this.http.get<Parcial[]>(`${this.base}/${periodoId}/parciales`));
  }

  async crearParcial(periodoId: number, datos: ParcialCreate): Promise<Parcial> {
    return this.req(this.http.post<Parcial>(`${this.base}/${periodoId}/parciales`, datos));
  }

  async actualizarParcial(
    periodoId: number,
    parcialId: number,
    datos: ParcialUpdate,
  ): Promise<Parcial> {
    return this.req(
      this.http.patch<Parcial>(`${this.base}/${periodoId}/parciales/${parcialId}`, datos),
    );
  }

  async eliminarParcial(periodoId: number, parcialId: number): Promise<void> {
    await this.req(this.http.delete<void>(`${this.base}/${periodoId}/parciales/${parcialId}`));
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
