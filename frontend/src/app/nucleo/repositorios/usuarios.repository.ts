import { InjectionToken } from '@angular/core';
import { Rol, UsuarioOut } from '@nucleo/dominio';

/** Tabla `usuarios`; CRUD API pendiente. `Rol` `superadmin/admin/cafeteria`. */
export interface UsuariosRepository {
  listar(rol?: Rol): Promise<UsuarioOut[]>;
  obtener(id: number): Promise<UsuarioOut>;
}
export const USUARIOS_REPOSITORY = new InjectionToken<UsuariosRepository>('USUARIOS_REPOSITORY');
