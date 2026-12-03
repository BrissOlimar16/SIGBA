import { inject } from '@angular/core';
import { AuthService } from '@nucleo/auth/auth.service';
import { rutaInicialParaRol } from '@nucleo/seguridad';

/**
 * `redirectTo` funcional para las rutas `''` y `**`. En la maqueta mantiene
 * `/admin/inicio`; en modo autenticado respeta el rol (cafetería → `/terminal`).
 * Se resuelve en el contexto de inyección del router, antes de los guards.
 */
export function redirigirSegunRol(): string {
  const auth = inject(AuthService);
  if (!auth.enabled()) return '/admin/inicio';
  return rutaInicialParaRol(auth.rol());
}
