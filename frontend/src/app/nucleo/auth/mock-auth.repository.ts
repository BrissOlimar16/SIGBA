import { Injectable } from '@angular/core';
import { LoginRequest, MensajeOut, RefreshRequest, Rol, TokenPar } from '@nucleo/dominio';
import { AuthRepository } from './auth.repository';
import { decodeJwt } from './jwt';

/**
 * `MockAuthRepository` OFFLINE. **Sin backend.** No inventa endpoint HTTP; no
 * verifica contra servidor. `AuthRepository`. `enabled` `AuthService` NO se
 * activa; `authGuard` sigue no bloqueando. `JWT` mock no firmado; no
 * `JWT_SECRET`. Para probar el rol de cafetería, usar usuario `cafeteria`.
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
    const rol: Rol = username.toLowerCase() === 'cafeteria' ? 'cafeteria' : 'superadmin';
    return makeTokenPair(username, rol);
  }

  async refresh(req: RefreshRequest): Promise<TokenPar> {
    await Promise.resolve();
    if (!req.refresh_token)
      throw Object.assign(new Error('Credenciales inválidas'), { status: 401 });
    // El refresh token mock también codifica el rol: no lo elevamos a superadmin.
    const rol = decodeJwt(req.refresh_token)?.rol ?? 'superadmin';
    return makeTokenPair('usuario-mock', rol);
  }

  async logout(): Promise<MensajeOut> {
    await Promise.resolve();
    return { mensaje: 'Sesión cerrada' };
  }
}

/** Token mock explícito para pruebas de roles; no depende del `username`. */
export function crearTokensMock(rol: Rol, username = 'usuario-mock'): TokenPar {
  return makeTokenPair(username, rol);
}

function makeTokenPair(username: string, rol: Rol): TokenPar {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: firmar({
      sub: '1',
      rol,
      typ: 'access',
      iat: now,
      exp: now + 3600,
      username,
    }),
    refresh_token: firmar({
      sub: '1',
      rol,
      typ: 'refresh',
      iat: now,
      exp: now + 86400,
      username,
    }),
    token_type: 'bearer',
  };
}

function firmar(payload: Record<string, unknown>): string {
  return [b64url({ alg: 'none', typ: 'JWT' }), b64url(payload), 'mock'].join('.');
}

function b64url(obj: unknown): string {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let binario = '';
  for (const byte of bytes) binario += String.fromCharCode(byte);
  return btoa(binario).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}
