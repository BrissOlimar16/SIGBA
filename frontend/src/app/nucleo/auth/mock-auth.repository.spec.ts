import { decodeJwt } from './jwt';
import { MockAuthRepository } from './mock-auth.repository';

describe('MockAuthRepository', () => {
  const repo = new MockAuthRepository();

  it('el usuario cafeteria recibe el rol cafeteria', async () => {
    const tokens = await repo.login({ username: ' cafeteria ', password: 'x' });
    expect(decodeJwt(tokens.access_token)?.rol).toBe('cafeteria');
    expect(decodeJwt(tokens.refresh_token)?.rol).toBe('cafeteria');
  });

  it('los demás usuarios siguen recibiendo superadmin', async () => {
    const tokens = await repo.login({ username: 'admin', password: 'x' });
    expect(decodeJwt(tokens.access_token)?.rol).toBe('superadmin');
  });

  it('refresh no eleva el rol a superadmin', async () => {
    const originales = await repo.login({ username: 'cafeteria', password: 'x' });
    const renovados = await repo.refresh({ refresh_token: originales.refresh_token });
    expect(decodeJwt(renovados.access_token)?.rol).toBe('cafeteria');
  });

  it('sin credenciales rechaza con 401', async () => {
    await expect(repo.login({ username: '', password: 'x' })).rejects.toMatchObject({
      status: 401,
    });
  });
});
