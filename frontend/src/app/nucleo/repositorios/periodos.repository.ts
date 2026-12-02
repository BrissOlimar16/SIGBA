import { InjectionToken } from '@angular/core';
import { Periodo, PeriodoCafeteria } from '@nucleo/dominio';

/** `GET /api/periodos`, `GET /api/periodos/{id}/cafeterias`, `PATCH .../cupo`. */
export interface PeriodosRepository {
  listar(activo?: boolean): Promise<Periodo[]>;
  periodoActivo(): Promise<Periodo | null>;
  cafeterias(periodoId: number): Promise<PeriodoCafeteria[]>;
  actualizarCupo(periodoId: number, cafeteriaId: number, cupo: number): Promise<PeriodoCafeteria>;
}
export const PERIODOS_REPOSITORY = new InjectionToken<PeriodosRepository>('PERIODOS_REPOSITORY');
