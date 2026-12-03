import { AUTH_ENABLED, AUTH_REPOSITORY } from './auth.repository';
import { HttpAuthRepository } from './http-auth.repository';
import { MockAuthRepository } from './mock-auth.repository';

export * from './auth.repository';
export * from './auth.service';
export * from './token-storage';
export * from './jwt';
export * from './mock-auth.repository';
export * from './http-auth.repository';

/** Con `http: true` registra `HttpAuthRepository` y activa `authGuard`. */
export function provideAuth(options: { http?: boolean } = {}) {
  return options.http
    ? [
        { provide: AUTH_REPOSITORY, useClass: HttpAuthRepository },
        { provide: AUTH_ENABLED, useValue: true },
      ]
    : [
        { provide: AUTH_REPOSITORY, useClass: MockAuthRepository },
        { provide: AUTH_ENABLED, useValue: false },
      ];
}
