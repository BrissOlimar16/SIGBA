import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '@nucleo/auth/auth.service';

/**
 * Interceptor preparado. **No-op** mientras `AuthService.enabled` sea `false`.
 * En la fase posterior: añadir `Authorization: Bearer`, en `401` intentar
 * `POST /api/auth/refresh` (single-use), reenviar una vez, luego logout; `403`.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  if (!auth.enabled()) return next(req);
  const token = auth.accessToken();
  const authReq = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(authReq);
};
