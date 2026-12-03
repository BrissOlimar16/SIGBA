import { ApiError } from '@nucleo/dominio';
import { MockFacialRepository } from './mock-facial.repository';

describe('MockFacialRepository', () => {
  const datos = (codigo: string) => ({
    codigo_lector: codigo,
    fotograma: 'data:image/jpeg;base64,x',
  });

  it('conserva el mapeo por última cifra', async () => {
    const repo = new MockFacialRepository();
    await expect(repo.validar(datos('1234'))).resolves.toBe('exitoso');
    await expect(repo.validar(datos('1235'))).resolves.toBe('exitoso');
    await expect(repo.validar(datos('1239'))).resolves.toBe('exitoso');
    await expect(repo.validar(datos('1231'))).resolves.toBe('no_encontrado');
  });

  it('rechaza un fotograma vacío', async () => {
    const repo = new MockFacialRepository();
    await expect(repo.validar({ codigo_lector: '1234', fotograma: '' })).rejects.toBeInstanceOf(
      ApiError,
    );
  });

  it('registra copias de los fotogramas en memoria', async () => {
    const repo = new MockFacialRepository();
    const fotogramas = ['a', 'b', 'c'];
    const rostros = await repo.registrar({
      referencia: '202410284',
      fotogramas,
      consentimiento: true,
    });

    expect(rostros).toHaveLength(3);
    expect(rostros[0]).toMatchObject({
      version_modelo: 'mock-v1',
      calidad: 1,
      estudiante_id: 202410284,
    });
    expect(rostros.map((rostro) => rostro.id)).toEqual([1, 2, 3]);
    expect(fotogramas).toEqual(['a', 'b', 'c']);
  });

  it('sin consentimiento o sin fotogramas no registra', async () => {
    const repo = new MockFacialRepository();
    await expect(
      repo.registrar({ referencia: '202410284', fotogramas: ['a'], consentimiento: false }),
    ).rejects.toBeInstanceOf(ApiError);
    await expect(
      repo.registrar({ referencia: '202410284', fotogramas: [], consentimiento: true }),
    ).rejects.toBeInstanceOf(ApiError);
  });
});
