import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '@nucleo/auth/auth.service';

/**
 * Preparado para la fase autenticada. Con `enabled=false` no bloquea (maqueta).
 * Con `enabled=true` redirige a `/login` conservando el destino solicitado.
 */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  if (!auth.enabled() || auth.autenticado()) return true;
  const router = inject(Router);
  return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};
