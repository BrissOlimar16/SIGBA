import { InjectionToken } from '@angular/core';
import { Beca, BecaCreate, EstatusBeca, FiltroBecas } from '@nucleo/dominio';

/** `GET/POST /api/becas`. */
export interface BecasRepository {
  listar(filtros?: FiltroBecas | EstatusBeca): Promise<Beca[]>;
  porEstudiante(estudianteId: number): Promise<Beca[]>;
  crear(datos: BecaCreate): Promise<Beca>;
}
export const BECAS_REPOSITORY = new InjectionToken<BecasRepository>('BECAS_REPOSITORY');
