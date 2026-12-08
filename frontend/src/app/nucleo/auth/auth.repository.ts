import { InjectionToken } from '@angular/core';
import { LoginRequest, MensajeOut, RefreshRequest, TokenPar } from '@nucleo/dominio';

/** `POST /api/auth/login|refresh|logout`. Sin `/api/auth/me`. */
export interface AuthRepository {
  login(req: LoginRequest): Promise<TokenPar>;
  refresh(req: RefreshRequest): Promise<TokenPar>;
  logout(req: RefreshRequest): Promise<MensajeOut>;
}

export const AUTH_REPOSITORY = new InjectionToken<AuthRepository>('AUTH_REPOSITORY');

export const AUTH_ENABLED = new InjectionToken<boolean>('AUTH_ENABLED');
