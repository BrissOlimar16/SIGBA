import { inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { AuthService } from '@nucleo/auth/auth.service';

/** Preparado. No se aplica en rutas todavía. */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  if (!auth.enabled()) return true;
  return auth.autenticado();
};
