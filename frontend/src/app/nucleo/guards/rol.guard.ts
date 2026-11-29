import { inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { Rol } from '@nucleo/dominio';
import { AuthService } from '@nucleo/auth/auth.service';

/** `data.roles`. `superadmin` satisface siempre. Preparado, no aplicado. */
export const rolGuard = (roles: Rol[]): CanActivateFn => {
  return () => {
    const auth = inject(AuthService);
    if (!auth.enabled()) return true;
    const rol = auth.rol();
    if (rol === 'superadmin') return true;
    return !!rol && roles.includes(rol);
  };
};
