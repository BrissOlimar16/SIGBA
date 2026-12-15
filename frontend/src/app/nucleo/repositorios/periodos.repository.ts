import { InjectionToken } from '@angular/core';
import {
  ActivacionPeriodo,
  Parcial,
  ParcialCreate,
  ParcialUpdate,
  Periodo,
  PeriodoCafeteria,
  PeriodoCreate,
  PeriodoUpdate,
  ResumenCierrePeriodo,
} from '@nucleo/dominio';

/** `GET/PATCH /api/periodos`, parciales y cupos por cafetería. */
export interface PeriodosRepository {
  listar(activo?: boolean): Promise<Periodo[]>;
  periodoActivo(): Promise<Periodo | null>;
  crear(datos: PeriodoCreate): Promise<Periodo>;
  actualizar(periodoId: number, datos: PeriodoUpdate): Promise<Periodo>;
  activar(periodoId: number): Promise<ActivacionPeriodo>;
  cerrar(periodoId: number, motivo?: string | null): Promise<ResumenCierrePeriodo>;
  parciales(periodoId: number): Promise<Parcial[]>;
  crearParcial(periodoId: number, datos: ParcialCreate): Promise<Parcial>;
  actualizarParcial(periodoId: number, parcialId: number, datos: ParcialUpdate): Promise<Parcial>;
  eliminarParcial(periodoId: number, parcialId: number): Promise<void>;
  cafeterias(periodoId: number): Promise<PeriodoCafeteria[]>;
  actualizarCupo(periodoId: number, cafeteriaId: number, cupo: number): Promise<PeriodoCafeteria>;
}
export const PERIODOS_REPOSITORY = new InjectionToken<PeriodosRepository>('PERIODOS_REPOSITORY');
