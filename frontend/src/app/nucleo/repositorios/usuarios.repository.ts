import { InjectionToken } from '@angular/core';
import { Rol, UsuarioCreate, UsuarioOut, UsuarioUpdate } from '@nucleo/dominio';

/** CRUD de usuarios. `GET/POST /api/usuarios`, `PATCH /api/usuarios/{id}`. */
export interface UsuariosRepository {
  listar(rol?: Rol): Promise<UsuarioOut[]>;
  obtener(id: number): Promise<UsuarioOut>;
  crear(datos: UsuarioCreate): Promise<UsuarioOut>;
  actualizar(id: number, datos: UsuarioUpdate): Promise<UsuarioOut>;
}
export const USUARIOS_REPOSITORY = new InjectionToken<UsuariosRepository>('USUARIOS_REPOSITORY');
