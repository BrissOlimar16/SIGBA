import { InjectionToken } from '@angular/core';
import { FaltaOut, FiltroFaltas } from '@nucleo/dominio';

/** `GET /api/faltas`, `POST /api/faltas/{id}/anular`. */
export interface FaltasRepository {
  listar(filtros?: FiltroFaltas): Promise<FaltaOut[]>;
  anular(id: number, motivo: string): Promise<FaltaOut>;
}

export const FALTAS_REPOSITORY = new InjectionToken<FaltasRepository>('FALTAS_REPOSITORY');
