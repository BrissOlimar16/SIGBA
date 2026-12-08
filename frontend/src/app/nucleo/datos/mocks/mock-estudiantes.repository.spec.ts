import { MockEstudiantesRepository } from './mock-estudiantes.repository';

describe('MockEstudiantesRepository', () => {
  it('lista, obtiene, crea y 409', async () => {
    const r = new MockEstudiantesRepository();
    const all = await r.listar();
    expect(all.length).toBeGreaterThan(0);
    expect((await r.obtener(all[0].id)).matricula).toBe(all[0].matricula);
    const nuevo = await r.crear({ matricula: 'X-NEW', nombres: 'Ana' });
    expect(nuevo.origen).toBe('manual');
    expect(nuevo.activo).toBe(true);
    await expect(r.crear({ matricula: 'X-NEW', nombres: 'B' })).rejects.toMatchObject({
      status: 409,
    });
    await expect(r.obtener(99999)).rejects.toMatchObject({ status: 404 });
  });
});
