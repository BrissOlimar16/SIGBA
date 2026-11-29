import { Injectable } from '@angular/core';
import { LoginRequest, MensajeOut, RefreshRequest, Rol, TokenPar } from '@nucleo/dominio';
import { AuthRepository } from './auth.repository';

/**
 * `MockAuthRepository` OFFLINE. **Sin backend.** No inventa endpoint HTTP; no
 * verifica contra servidor. `AuthRepository`. `enabled` `AuthService` NO se
 * activa; `authGuard` sigue no bloqueando. `JWT` mock no firmado; no
 * `JWT_SECRET`. `Rol.superadmin`. `TokenPar`. `usuario` `null`.
 */
@Injectable()
export class MockAuthRepository implements AuthRepository {
  async login(req: LoginRequest): Promise<TokenPar> {
    await Promise.resolve();
    const username = req.username?.trim() ?? '';
    if (!username || !req.password) {
      throw Object.assign(new Error('Credenciales inválidas'), {
        status: 401,
        name: 'MockAuthError',
      });
    }
    return makeTokenPair(username, 'superadmin');
  }

  async refresh(req: RefreshRequest): Promise<TokenPar> {
    await Promise.resolve();
    if (!req.refresh_token)
      throw Object.assign(new Error('Credenciales inválidas'), { status: 401 });
    return makeTokenPair('usuario-mock', 'superadmin');
  }

  async logout(): Promise<MensajeOut> {
    await Promise.resolve();
    return { mensaje: 'Sesión cerrada' };
  }
}

function makeTokenPair(username: string, rol: Rol): TokenPar {
  const now = Math.floor(Date.now() / 1000);
  const access = [
    b64url({ alg: 'none', typ: 'JWT' }),
    b64url({ sub: '1', rol, typ: 'access', iat: now, exp: now + 3600, username }),
    'mock',
  ].join('.');
  return { access_token: access, refresh_token: `mock-refresh-${now}`, token_type: 'bearer' };
}

function b64url(obj: unknown): string {
  const json = JSON.stringify(obj);
  const b = btoa(unescape(encodeURIComponent(json)));
  return b.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}
