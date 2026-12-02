import {
  HttpContextToken,
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from '@nucleo/auth/auth.service';

const REINTENTADO = new HttpContextToken<boolean>(() => false);
let refrescoEnCurso: Promise<boolean> | null = null;

function esAuth(url: string): boolean {
  return /\/api\/auth\/(login|refresh|logout)(?:[/?]|$)/.test(url);
}

function refrescarUnaVez(auth: AuthService): Promise<boolean> {
  if (!refrescoEnCurso) {
    refrescoEnCurso = auth.refresh().finally(() => {
      refrescoEnCurso = null;
    });
  }
  return refrescoEnCurso;
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  if (!auth.enabled() || esAuth(req.url) || req.context.get(REINTENTADO)) return next(req);
  const router = inject(Router);

  const conToken = (peticion: HttpRequest<unknown>): HttpRequest<unknown> => {
    const token = auth.accessToken();
    return token ? peticion.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : peticion;
  };

  return next(conToken(req)).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401) return throwError(() => error);
      return from(refrescarUnaVez(auth)).pipe(
        switchMap((refrescado) => {
          if (!refrescado) {
            auth.limpiarSesion();
            void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
            return throwError(() => error);
          }
          const reintento = req.clone({ context: req.context.set(REINTENTADO, true) });
          return next(conToken(reintento));
        }),
      );
    }),
  );
};
