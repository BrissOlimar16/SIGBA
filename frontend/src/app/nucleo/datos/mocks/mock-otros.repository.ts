import {
  Asistencia,
  FaltaOut,
  PermisoOut,
  Cafeteria,
  TipoServicioOut,
  Periodo,
  PeriodoCafeteria,
  RegistroAsistencia,
  RegistroAsistenciaContingencia,
} from '@nucleo/dominio';
import {
  AsistenciaRepository,
  FaltasRepository,
  PermisosRepository,
  CafeteriasRepository,
  TiposServicioRepository,
  PeriodosRepository,
} from '@nucleo/repositorios';
import { tick } from './utils';

export class MockFaltasRepository implements FaltasRepository {
  async listar(): Promise<FaltaOut[]> {
    await tick();
    return [];
  }
  async anular(): Promise<FaltaOut> {
    await tick();
    throw new Error('sin datos mock');
  }
}
export class MockPermisosRepository implements PermisosRepository {
  async listar(): Promise<PermisoOut[]> {
    await tick();
    return [];
  }
  async crear(): Promise<PermisoOut> {
    await tick();
    throw new Error('sin datos mock');
  }
  async autorizar(): Promise<PermisoOut> {
    await tick();
    throw new Error('sin datos mock');
  }
}
export class MockCafeteriasRepository implements CafeteriasRepository {
  async listar(): Promise<Cafeteria[]> {
    await tick();
    return [
      { id: 1, nombre: 'Cafetería 1', activa: true },
      { id: 2, nombre: 'Cafetería 2', activa: true },
    ];
  }
}
export class MockTiposServicioRepository implements TiposServicioRepository {
  async listar(): Promise<TipoServicioOut[]> {
    await tick();
    return [
      { id: 1, nombre: 'desayuno', hora_inicio: '07:30', hora_fin: '12:00' },
      { id: 2, nombre: 'comida', hora_inicio: '13:00', hora_fin: '15:30' },
    ];
  }
}
export class MockPeriodosRepository implements PeriodosRepository {
  async listar(): Promise<Periodo[]> {
    await tick();
    return [];
  }
  async periodoActivo(): Promise<Periodo | null> {
    await tick();
    return null;
  }
  async cafeterias(): Promise<PeriodoCafeteria[]> {
    await tick();
    return [];
  }
}

export class MockAsistenciaRepository implements AsistenciaRepository {
  private seq = 500;

  async listar(): Promise<Asistencia[]> {
    await tick();
    return [];
  }

  async registrar(datos: RegistroAsistencia): Promise<Asistencia> {
    await tick();
    return this.resultado(datos);
  }

  async contingencia(datos: RegistroAsistenciaContingencia): Promise<Asistencia> {
    await tick();
    return { ...this.resultado(datos), origen: 'contingencia', motivo: datos.motivo };
  }

  private resultado(datos: RegistroAsistencia): Asistencia {
    return {
      id: ++this.seq,
      beca_id: 0,
      cafeteria_id: 0,
      tipo_servicio_id: datos.tipo_servicio_id,
      fecha: new Date().toISOString().slice(0, 10),
      fecha_hora: new Date().toISOString(),
      metodo_identificacion: datos.metodo,
      origen: 'normal',
      motivo: datos.motivo ?? null,
    };
  }
}
