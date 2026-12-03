import { AccessTokenPayload } from '@nucleo/dominio';

/** Decodifica un JWT localmente. NO verifica firma (`JWT_SECRET` nunca va al frontend). */
export function decodeJwt(token: string): AccessTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const json = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(decodeURIComponent(escape(json))) as AccessTokenPayload;
    return payload;
  } catch {
    return null;
  }
}

export function isExpired(payload: AccessTokenPayload | null): boolean {
  if (!payload) return true;
  return payload.exp * 1000 <= Date.now();
}
