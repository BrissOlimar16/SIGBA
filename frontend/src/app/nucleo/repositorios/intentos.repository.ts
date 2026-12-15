import { InjectionToken } from '@angular/core';
import { FiltroIntentos, IntentoVerificacion } from '@nucleo/dominio';

/** `GET /api/asistencia/intentos`. */
export interface IntentosRepository {
  listar(filtros?: FiltroIntentos): Promise<IntentoVerificacion[]>;
}
export const INTENTOS_REPOSITORY = new InjectionToken<IntentosRepository>('INTENTOS_REPOSITORY');
