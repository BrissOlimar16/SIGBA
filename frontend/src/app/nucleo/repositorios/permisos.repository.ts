import { InjectionToken } from '@angular/core';
import { EstatusPermiso, PermisoCreate, PermisoOut } from '@nucleo/dominio';

/** `GET/POST /api/permisos`, `POST /api/permisos/{id}/autorizar`, `POST /api/permisos/{id}/rechazar`. */
export interface PermisosRepository {
  listar(estatus?: EstatusPermiso): Promise<PermisoOut[]>;
  crear(faltaId: number, datos: PermisoCreate): Promise<PermisoOut>;
  autorizar(id: number): Promise<PermisoOut>;
  rechazar(id: number): Promise<PermisoOut>;
}

export const PERMISOS_REPOSITORY = new InjectionToken<PermisosRepository>('PERMISOS_REPOSITORY');
