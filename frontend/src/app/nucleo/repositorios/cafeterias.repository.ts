import { InjectionToken } from '@angular/core';
import { Cafeteria, HorarioCafeteria } from '@nucleo/dominio';

/** `GET /api/cafeterias` y horarios por cafetería. */
export interface CafeteriasRepository {
  listar(activa?: boolean): Promise<Cafeteria[]>;
  horarios(cafeteriaId: number): Promise<HorarioCafeteria[]>;
  actualizarHorario(
    cafeteriaId: number,
    tipoServicioId: number,
    datos: Pick<HorarioCafeteria, 'hora_inicio' | 'hora_fin'>,
  ): Promise<HorarioCafeteria>;
}
export const CAFETERIAS_REPOSITORY = new InjectionToken<CafeteriasRepository>(
  'CAFETERIAS_REPOSITORY',
);
