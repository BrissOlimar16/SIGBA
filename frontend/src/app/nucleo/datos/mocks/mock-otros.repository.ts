import {
  Asistencia,
  Beca,
  BecaCreate,
  BecaReasignarRequest,
  Cafeteria,
  EstatusBeca,
  EstatusLista,
  FaltaOut,
  FiltroBecas,
  ListaEspera,
  ListaEsperaCreate,
  ListaEsperaUpdate,
  Periodo,
  PeriodoCafeteria,
  PermisoOut,
  RegistroAsistencia,
  RegistroAsistenciaContingencia,
  TipoServicioOut,
} from '@nucleo/dominio';
import {
  AsistenciaRepository,
  BecasRepository,
  CafeteriasRepository,
  FaltasRepository,
  ListaEsperaRepository,
  PeriodosRepository,
  PermisosRepository,
  TiposServicioRepository,
} from '@nucleo/repositorios';
import { clone, tick } from './utils';

const PERIODO: Periodo = {
  id: 1,
  nombre: 'Periodo prueba',
  fecha_inicio: '2026-01-01',
  fecha_fin: '2026-05-01',
  max_faltas: 6,
  umbral_alerta: 5,
  activo: true,
};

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
  private readonly cupos: PeriodoCafeteria[] = [
    { periodo_id: 1, cafeteria_id: 1, cupo: 100 },
    { periodo_id: 1, cafeteria_id: 2, cupo: 200 },
  ];

  async listar(): Promise<Periodo[]> {
    await tick();
    return [clone(PERIODO)];
  }
  async periodoActivo(): Promise<Periodo | null> {
    await tick();
    return clone(PERIODO);
  }
  async cafeterias(periodoId: number): Promise<PeriodoCafeteria[]> {
    await tick();
    return clone(this.cupos.filter((c) => c.periodo_id === periodoId));
  }
  async actualizarCupo(
    periodoId: number,
    cafeteriaId: number,
    cupo: number,
  ): Promise<PeriodoCafeteria> {
    await tick();
    const fila = this.cupos.find(
      (c) => c.periodo_id === periodoId && c.cafeteria_id === cafeteriaId,
    );
    if (!fila) throw new Error('Periodo/cafetería no configurado');
    fila.cupo = cupo;
    return clone(fila);
  }
}

export class MockBecasRepository implements BecasRepository {
  private data: Beca[] = [
    {
      id: 1,
      estudiante_id: 1,
      periodo_id: 1,
      cafeteria_id: 1,
      estatus: 'activa',
      fecha_activacion: '2026-01-02T10:00:00Z',
      fecha_cancelacion: null,
      motivo: null,
    },
  ];
  private seq = 10;

  async listar(filtros: FiltroBecas | EstatusBeca = {}): Promise<Beca[]> {
    await tick();
    const opciones = typeof filtros === 'string' ? { estatus: filtros } : filtros;
    return clone(
      this.data.filter(
        (b) =>
          (opciones.periodo_id === undefined || b.periodo_id === opciones.periodo_id) &&
          (opciones.cafeteria_id === undefined || b.cafeteria_id === opciones.cafeteria_id) &&
          (!opciones.estatus || b.estatus === opciones.estatus),
      ),
    );
  }
  async porEstudiante(estudianteId: number): Promise<Beca[]> {
    await tick();
    return clone(this.data.filter((b) => b.estudiante_id === estudianteId));
  }
  async crear(datos: BecaCreate): Promise<Beca> {
    await tick();
    const nueva: Beca = {
      id: ++this.seq,
      estudiante_id: datos.estudiante_id,
      periodo_id: datos.periodo_id,
      cafeteria_id: datos.cafeteria_id,
      estatus: datos.estatus ?? 'activa',
      fecha_activacion: new Date().toISOString(),
      fecha_cancelacion: null,
      motivo: null,
    };
    this.data.push(nueva);
    return clone(nueva);
  }

  async reasignar(estudianteId: number, datos: BecaReasignarRequest): Promise<Beca> {
    await tick();
    const mismaFila = this.data.find(
      (b) => b.estudiante_id === estudianteId && b.periodo_id === datos.periodo_id,
    );
    if (mismaFila) {
      mismaFila.cafeteria_id = datos.cafeteria_id;
      mismaFila.estatus = 'activa';
      mismaFila.fecha_activacion = new Date().toISOString();
      mismaFila.fecha_cancelacion = null;
      mismaFila.motivo = null;
      return clone(mismaFila);
    }
    const nueva: Beca = {
      id: ++this.seq,
      estudiante_id: estudianteId,
      periodo_id: datos.periodo_id,
      cafeteria_id: datos.cafeteria_id,
      estatus: 'activa',
      fecha_activacion: new Date().toISOString(),
      fecha_cancelacion: null,
      motivo: null,
    };
    this.data.push(nueva);
    return clone(nueva);
  }

  async cancelar(becaId: number, motivo: string): Promise<Beca> {
    await tick();
    const beca = this.data.find((b) => b.id === becaId);
    if (!beca) throw new Error('Beca no encontrada');
    beca.estatus = 'cancelada';
    beca.fecha_cancelacion = new Date().toISOString();
    beca.motivo = motivo;
    return clone(beca);
  }
}

export class MockListaEsperaRepository implements ListaEsperaRepository {
  private data: ListaEspera[] = [];
  private seq = 20;

  async listar(periodoId?: number, estatus?: EstatusLista): Promise<ListaEspera[]> {
    await tick();
    return clone(
      this.data.filter(
        (e) =>
          (periodoId === undefined || e.periodo_id === periodoId) &&
          (!estatus || e.estatus === estatus),
      ),
    );
  }
  async crear(datos: ListaEsperaCreate): Promise<ListaEspera> {
    await tick();
    const entrada: ListaEspera = {
      id: ++this.seq,
      periodo_id: datos.periodo_id,
      nombres: datos.nombres,
      apellidos: datos.apellidos ?? '',
      matricula: datos.matricula ?? null,
      contacto: datos.contacto ?? null,
      posicion: datos.posicion ?? this.data.length + 1,
      estatus: 'esperando',
    };
    this.data.push(entrada);
    return clone(entrada);
  }
  async actualizar(id: number, datos: ListaEsperaUpdate): Promise<ListaEspera> {
    await tick();
    const entrada = this.data.find((e) => e.id === id);
    if (!entrada) throw new Error('Entrada no encontrada');
    Object.assign(entrada, datos);
    return clone(entrada);
  }

  async promover(id: number, cafeteriaId: number): Promise<Beca> {
    await tick();
    const entrada = this.data.find((e) => e.id === id);
    if (!entrada) throw new Error('Entrada no encontrada');
    if (entrada.estatus !== 'esperando') throw new Error('La entrada ya no está en lista de espera');
    entrada.estatus = 'promovido';
    const beca: Beca = {
      id: ++this.seq,
      estudiante_id: this.seq,
      periodo_id: entrada.periodo_id,
      cafeteria_id: cafeteriaId,
      estatus: 'activa',
      fecha_activacion: new Date().toISOString(),
      fecha_cancelacion: null,
      motivo: null,
    };
    return clone(beca);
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
