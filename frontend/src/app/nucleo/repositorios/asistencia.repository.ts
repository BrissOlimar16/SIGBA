import { InjectionToken } from '@angular/core';
import { Asistencia, RegistroAsistencia, RegistroAsistenciaContingencia } from '@nucleo/dominio';

export interface AsistenciaRepository {
  listar(filtros?: { cafeteria_id?: number; fecha?: string }): Promise<Asistencia[]>;
  registrar(datos: RegistroAsistencia): Promise<Asistencia>;
  contingencia(datos: RegistroAsistenciaContingencia): Promise<Asistencia>;
}

export const ASISTENCIA_REPOSITORY = new InjectionToken<AsistenciaRepository>(
  'ASISTENCIA_REPOSITORY',
);
