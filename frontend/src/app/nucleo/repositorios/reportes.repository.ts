import { InjectionToken } from '@angular/core';

export interface FiltroReporte {
  cafeteria_id?: number;
  parcial_id?: number;
}

/** `GET /api/reportes/periodos/{id}/pdf`. */
export interface ReportesRepository {
  descargarPdf(periodoId: number, filtros?: FiltroReporte): Promise<Blob>;
}
export const REPORTES_REPOSITORY = new InjectionToken<ReportesRepository>('REPORTES_REPOSITORY');
