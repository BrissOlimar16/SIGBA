import { InjectionToken } from '@angular/core';
import { Beca, BecaCreate, BecaReasignarRequest, EstatusBeca, FiltroBecas } from '@nucleo/dominio';

/** `GET/POST /api/becas`. */
export interface BecasRepository {
  listar(filtros?: FiltroBecas | EstatusBeca): Promise<Beca[]>;
  porEstudiante(estudianteId: number): Promise<Beca[]>;
  crear(datos: BecaCreate): Promise<Beca>;
  reasignar(estudianteId: number, datos: BecaReasignarRequest): Promise<Beca>;
  cancelar(becaId: number, motivo: string): Promise<Beca>;
}
export const BECAS_REPOSITORY = new InjectionToken<BecasRepository>('BECAS_REPOSITORY');
