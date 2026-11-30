import { decodeJwt, isExpired } from './jwt';

function b64(o: unknown): string {
  return btoa(JSON.stringify(o)).replace(/=+$/, '');
}
describe('jwt', () => {
  const payload = { sub: '1', rol: 'superadmin' as const, typ: 'access', iat: 1, exp: 9999999999 };
  const token = `${b64({ alg: 'HS256' })}.${b64(payload)}.sig`;
  it('decodifica sin verificar firma', () => {
    expect(decodeJwt(token)?.rol).toBe('superadmin');
    expect(decodeJwt('x')).toBeNull();
  });
  it('isExpired', () => {
    expect(isExpired(decodeJwt(token))).toBe(false);
    expect(isExpired({ ...payload, exp: 1 })).toBe(true);
  });
});
