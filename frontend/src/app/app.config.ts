import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import localeEsExtra from '@angular/common/locales/extra/es';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';
import { routes } from './app.routes';
import { provideMockData } from './nucleo/datos';
import { provideAuth } from './nucleo/auth';
import { authInterceptor } from './nucleo/interceptores/auth.interceptor';

/**
 * Configuración raíz.
 *
 * - `provideHttpClient(withFetch())` queda registrado para la FASE POSTERIOR
 *   de integración. En esta fase **no se realiza ninguna llamada real**; los
 *   repositorios usan implementaciones mock (`provideMockData()`).
 * - `authInterceptor` está registrado pero **deshabilitado** (no-op) hasta que
 *   `AuthService.enabled` sea `true` en la fase de integración.
 * - `withComponentInputBinding` enlaza parámetros de ruta a `input()`.
 */
// Fase 0.5: locale `es`. Sin esto `DatePipe` lanza MissingLocaleDataError y app vacía.
registerLocaleData(localeEs, 'es', localeEsExtra);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: LOCALE_ID, useValue: 'es' },
    provideRouter(
      routes,
      withComponentInputBinding(),
      withViewTransitions(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
    ),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    provideAuth(),
    provideMockData(),
  ],
};
