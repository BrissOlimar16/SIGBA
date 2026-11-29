export * from './auth.repository';
export * from './auth.service';
export * from './token-storage';
export * from './jwt';

/** Registra `AuthRepository` mock deshabilitado. Fase posterior: Http + enabled. */
export function provideAuth() {
  return [
    // { provide: AUTH_REPOSITORY, useClass: HttpAuthRepository }, // fase posterior
    // AuthService.enabled -> true
  ];
}
