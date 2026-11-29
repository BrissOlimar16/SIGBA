import { InjectionToken } from '@angular/core';
import { Alerta, EstatusAlerta } from '@nucleo/dominio';

/** Tabla `alertas` existe; API pendiente. */
export interface AlertasRepository {
  listar(estatus?: EstatusAlerta): Promise<Alerta[]>;
  marcarAtendida(id: number): Promise<Alerta>;
}
export const ALERTAS_REPOSITORY = new InjectionToken<AlertasRepository>('ALERTAS_REPOSITORY');
