import { ApiError, MensajeOut, ResultadoVerificacion, Rostro } from '@nucleo/dominio';
import {
  FacialRepository,
  RegistroFacialRequest,
  ValidacionFacialRequest,
} from '@nucleo/repositorios';
import { clone, tick } from './utils';

/** Validación/registro facial simulado en memoria para tests. */
export class MockFacialRepository implements FacialRepository {
  private readonly fotogramas = new Map<string, string[]>();
  private seq = 0;

  async validar(datos: ValidacionFacialRequest): Promise<ResultadoVerificacion> {
    await tick();
    if (!datos.fotograma) throw new ApiError(400, 'Fotograma vacío');

    const ultimaCifra = datos.codigo_lector.trim().slice(-1);
    if (ultimaCifra === '4' || ultimaCifra === '5' || ultimaCifra === '9') return 'exitoso';
    return 'no_encontrado';
  }

  async registrar(datos: RegistroFacialRequest): Promise<Rostro[]> {
    await tick();
    if (!datos.consentimiento) throw new ApiError(403, 'Consentimiento requerido');
    if (datos.fotogramas.length === 0) throw new ApiError(400, 'Sin fotogramas');

    const copia = clone(datos.fotogramas);
    this.fotogramas.set(datos.referencia, copia);
    return copia.map(() => ({
      id: ++this.seq,
      estudiante_id: datos.estudiante_id ?? (Number(datos.referencia) || 0),
      version_modelo: 'mock-v1',
      calidad: 1,
      creado_en: new Date().toISOString(),
    }));
  }

  async borrarRostros(estudianteId: number): Promise<MensajeOut> {
    await tick();
    for (const referencia of this.fotogramas.keys()) {
      if (Number(referencia) === estudianteId) this.fotogramas.delete(referencia);
    }
    return { mensaje: 'Rostros eliminados' };
  }
}
