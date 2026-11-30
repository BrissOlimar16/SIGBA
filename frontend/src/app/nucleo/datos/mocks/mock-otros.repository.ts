import { FaltaOut, PermisoOut, Cafeteria, TipoServicioOut, Periodo } from '@nucleo/dominio';
import {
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
}
