import { InjectionToken } from '@angular/core';
import { Alerta, EstatusAlerta } from '@nucleo/dominio';

/** `GET /api/alertas`, `POST /api/alertas/{id}/atender`, `POST /api/alertas/{id}/confirmar-baja`. */
export interface AlertasRepository {
  listar(estatus?: EstatusAlerta): Promise<Alerta[]>;
  marcarAtendida(id: number): Promise<Alerta>;
  confirmarBaja(id: number, motivo: string): Promise<Alerta>;
}
export const ALERTAS_REPOSITORY = new InjectionToken<AlertasRepository>('ALERTAS_REPOSITORY');
