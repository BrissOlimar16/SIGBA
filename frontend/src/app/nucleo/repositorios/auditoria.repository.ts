import { InjectionToken } from '@angular/core';
import { Auditoria, FiltroAuditoria } from '@nucleo/dominio';

/** `GET /api/auditoria` con filtros opcionales. */
export interface AuditoriaRepository {
  listar(filtros?: FiltroAuditoria): Promise<Auditoria[]>;
  listarPorEntidad(entidad?: string): Promise<Auditoria[]>;
}
export const AUDITORIA_REPOSITORY = new InjectionToken<AuditoriaRepository>('AUDITORIA_REPOSITORY');
