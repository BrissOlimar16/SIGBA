import { InjectionToken } from '@angular/core';
import { ResultadoVerificacion, Rostro } from '@nucleo/dominio';

/**
 * Abstracción de validación/registro facial. Fase offline: implementación mock.
 * La fase posterior podrá aportar un `HttpFacialRepository` sin tocar las
 * pantallas ni inventar endpoints.
 */

/** Data URL JPEG generada en memoria por `CamaraService`. */
export type FotogramaFacial = string;

export interface ValidacionFacialRequest {
  codigo_lector: string;
  fotograma: FotogramaFacial;
}

export interface RegistroFacialRequest {
  /** Matrícula/identificador local de la maqueta; no un id de backend. */
  referencia: string;
  fotogramas: FotogramaFacial[];
  consentimiento: boolean;
}

export interface FacialRepository {
  validar(datos: ValidacionFacialRequest): Promise<ResultadoVerificacion>;
  registrar(datos: RegistroFacialRequest): Promise<Rostro[]>;
}

export const FACIAL_REPOSITORY = new InjectionToken<FacialRepository>('FACIAL_REPOSITORY');
