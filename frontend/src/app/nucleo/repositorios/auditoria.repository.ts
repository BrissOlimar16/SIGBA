import { InjectionToken } from '@angular/core';
import { Auditoria } from '@nucleo/dominio';

/** `auditoria` se escribe; lectura API pendiente. */
export interface AuditoriaRepository {
  listar(entidad?: string): Promise<Auditoria[]>;
}
export const AUDITORIA_REPOSITORY = new InjectionToken<AuditoriaRepository>('AUDITORIA_REPOSITORY');
