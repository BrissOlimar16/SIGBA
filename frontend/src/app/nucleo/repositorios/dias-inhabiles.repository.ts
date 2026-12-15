import { InjectionToken } from '@angular/core';
import { DiaInhabil, DiaInhabilCreate } from '@nucleo/dominio';

/** `GET/POST /api/dias-inhabiles`, `DELETE /api/dias-inhabiles/{id}`. */
export interface DiasInhabilesRepository {
  listar(periodoId?: number): Promise<DiaInhabil[]>;
  crear(datos: DiaInhabilCreate): Promise<DiaInhabil>;
  eliminar(id: number): Promise<void>;
}
export const DIAS_INHABILES_REPOSITORY = new InjectionToken<DiasInhabilesRepository>(
  'DIAS_INHABILES_REPOSITORY',
);
