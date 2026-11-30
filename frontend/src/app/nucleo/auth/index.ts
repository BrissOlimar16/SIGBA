import { AUTH_REPOSITORY } from './auth.repository';
import { MockAuthRepository } from './mock-auth.repository';
export * from './auth.repository';
export * from './auth.service';
export * from './token-storage';
export * from './jwt';
export * from './mock-auth.repository';

/** Registra `MockAuthRepository`. Sin backend. `AuthService.enabled` NO se activa; `authGuard` no bloquea. Fase posterior `HttpAuthRepository`+enabled. */
export function provideAuth() {
  return [{ provide: AUTH_REPOSITORY, useClass: MockAuthRepository }];
}
