import { AccessTokenPayload } from '@nucleo/dominio';

/** Decodifica un JWT localmente. NO verifica firma (`JWT_SECRET` nunca va al frontend). */
export function decodeJwt(token: string): AccessTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(
      new TextDecoder().decode(base64UrlToBytes(parts[1])),
    ) as AccessTokenPayload;
    return payload;
  } catch {
    return null;
  }
}

function base64UrlToBytes(segmento: string): Uint8Array {
  const base64 = segmento.replace(/-/g, '+').replace(/_/g, '/');
  const relleno = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const binario = atob(relleno);
  return Uint8Array.from(binario, (caracter) => caracter.charCodeAt(0));
}

export function isExpired(payload: AccessTokenPayload | null): boolean {
  if (!payload) return true;
  return payload.exp * 1000 <= Date.now();
}
