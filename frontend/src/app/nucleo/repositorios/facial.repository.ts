import { InjectionToken } from '@angular/core';
import { MensajeOut, ResultadoVerificacion, Rostro } from '@nucleo/dominio';

/** Data URL JPEG generada en memoria por `CamaraService`. */
export type FotogramaFacial = string;

export interface ValidacionFacialRequest {
  codigo_lector: string;
  fotograma: FotogramaFacial;
  estudiante_id?: number;
}

export interface RegistroFacialRequest {
  referencia: string;
  fotogramas: FotogramaFacial[];
  consentimiento: boolean;
  estudiante_id?: number;
}

export interface FacialRepository {
  validar(datos: ValidacionFacialRequest): Promise<ResultadoVerificacion>;
  registrar(datos: RegistroFacialRequest): Promise<Rostro[]>;
  borrarRostros(estudianteId: number): Promise<MensajeOut>;
}

export const FACIAL_REPOSITORY = new InjectionToken<FacialRepository>('FACIAL_REPOSITORY');
