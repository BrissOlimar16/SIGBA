import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Rol } from '@nucleo/dominio';
import { AuthService } from '@nucleo/auth/auth.service';
import { puedeAcceder, rutaInicialParaRol } from '@nucleo/seguridad';

/**
 * Lee `data.roles` de la ruta hija (generado desde la matriz de permisos).
 * Con `enabled=false` no bloquea; en modo autenticado redirige a un destino
 * permitido para el rol, sin bucles. `cafeteria` nunca accede a `/admin`.
 */
export const rolGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  if (!auth.enabled()) return true;

  const roles = (route.data['roles'] ?? []) as Rol[];
  const rol = auth.rol();
  const url = `/${route.pathFromRoot
    .flatMap((tramo) => tramo.url)
    .map((segmento) => segmento.path)
    .filter(Boolean)
    .join('/')}`;

  if (roles.length > 0 && rol && roles.includes(rol) && puedeAcceder(rol, url)) return true;

  const router = inject(Router);
  return router.createUrlTree([rutaInicialParaRol(rol)]);
};
