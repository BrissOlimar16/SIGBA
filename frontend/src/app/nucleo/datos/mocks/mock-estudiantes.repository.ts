import {
  ApiError,
  ConsentimientoCreate,
  ConsentimientoOut,
  CredencialResuelta,
  EstudianteCreate,
  EstudianteOut,
  EstudianteUpdate,
  RegistroEstudianteCreate,
  RegistroEstudianteOut,
} from '@nucleo/dominio';
import { ESTUDIANTES_MOCK } from '@nucleo/datos/estudiantes.mock';
import { EstudiantesRepository } from '@nucleo/repositorios';
import { clone, tick } from './utils';

/** Implementación mock de `EstudiantesRepository`. Misma forma `EstudianteOut`. */
export class MockEstudiantesRepository implements EstudiantesRepository {
  private data: EstudianteOut[] = clone(ESTUDIANTES_MOCK);
  private consentimientos = new Map<number, ConsentimientoOut>();
  private seq = 1000;

  async listar(
    filtros: Parameters<EstudiantesRepository['listar']>[0] = {},
  ): Promise<EstudianteOut[]> {
    await tick();
    return clone(
      this.data.filter((e) => {
        const okMatricula =
          !filtros.matricula || e.matricula.toLowerCase().includes(filtros.matricula.toLowerCase());
        const okNombres =
          !filtros.nombres ||
          `${e.nombres} ${e.apellidos}`.toLowerCase().includes(filtros.nombres.toLowerCase());
        const okLector = !filtros.codigo_lector || e.codigo_lector === filtros.codigo_lector;
        const okActivo = filtros.activo === undefined || e.activo === filtros.activo;
        return okMatricula && okNombres && okLector && okActivo;
      }),
    );
  }

  async obtener(id: number): Promise<EstudianteOut> {
    await tick();
    const found = this.data.find((e) => e.id === id);
    if (!found) throw new ApiError(404, 'Estudiante no encontrado');
    return clone(found);
  }

  async crear(datos: EstudianteCreate): Promise<EstudianteOut> {
    await tick();
    if (this.data.some((e) => e.matricula === datos.matricula))
      throw new ApiError(409, 'Matrícula ya registrada');
    if (datos.codigo_lector && this.data.some((e) => e.codigo_lector === datos.codigo_lector)) {
      throw new ApiError(409, 'Código de lector ya asignado');
    }
    const nuevo: EstudianteOut = {
      id: ++this.seq,
      matricula: datos.matricula,
      nombres: datos.nombres,
      apellidos: datos.apellidos ?? '',
      carrera_codigo: datos.carrera_codigo ?? null,
      carrera_nombre: datos.carrera_nombre ?? null,
      contacto: datos.contacto ?? null,
      codigo_lector: datos.codigo_lector ?? null,
      origen: 'manual',
      verificado_externo: false,
      activo: true,
    };
    this.data.push(nuevo);
    return clone(nuevo);
  }

  async registrar(datos: RegistroEstudianteCreate): Promise<RegistroEstudianteOut> {
    const creado = await this.crear(datos);
    const estudiante: EstudianteOut = {
      ...creado,
      origen: datos.verificado_externo ? 'externo' : 'manual',
      verificado_externo: datos.verificado_externo ?? false,
    };
    const idx = this.data.findIndex((e) => e.id === creado.id);
    this.data[idx] = estudiante;
    return {
      estudiante: clone(estudiante),
      beca: {
        id: ++this.seq,
        estudiante_id: creado.id,
        periodo_id: datos.periodo_id,
        cafeteria_id: datos.cafeteria_id,
        estatus: 'activa',
        fecha_activacion: new Date().toISOString(),
        fecha_cancelacion: null,
        fecha_finalizacion: null,
        motivo: null,
      },
      lista_espera_id: null,
      mensaje: 'Alumno registrado y beca asignada.',
    };
  }

  async actualizar(id: number, datos: EstudianteUpdate): Promise<EstudianteOut> {
    await tick();
    const idx = this.data.findIndex((e) => e.id === id);
    if (idx < 0) throw new ApiError(404, 'Estudiante no encontrado');
    this.data[idx] = { ...this.data[idx], ...datos };
    return clone(this.data[idx]);
  }

  async darBaja(id: number): Promise<EstudianteOut> {
    return this.actualizar(id, { activo: false });
  }

  async reactivar(id: number): Promise<EstudianteOut> {
    return this.actualizar(id, { activo: true });
  }

  async registrarCredencial(id: number, datos: { codigo_lector: string }): Promise<EstudianteOut> {
    await tick();
    const idx = this.data.findIndex((e) => e.id === id);
    if (idx < 0) throw new ApiError(404, 'Estudiante no encontrado');
    if (this.data.some((e, i) => i !== idx && e.codigo_lector === datos.codigo_lector)) {
      throw new ApiError(409, 'Código de lector ya asignado');
    }
    this.data[idx] = { ...this.data[idx], codigo_lector: datos.codigo_lector };
    return clone(this.data[idx]);
  }

  async resolverCredencial(codigo: string, _cafeteriaId?: number): Promise<CredencialResuelta> {
    await tick();
    const encontrado = this.data.find((e) => e.codigo_lector === codigo && e.activo);
    if (!encontrado) throw new ApiError(404, 'Credencial no encontrada o inactiva');
    return {
      estudiante_id: encontrado.id,
      matricula: encontrado.matricula,
      nombre_completo: `${encontrado.nombres} ${encontrado.apellidos}`.trim(),
      codigo_lector: encontrado.codigo_lector ?? codigo,
      activo: encontrado.activo,
      beca_id: null,
      cafeteria_id: null,
      cafeteria_nombre: null,
      mensaje: 'Credencial activa',
    };
  }

  async registrarConsentimiento(
    id: number,
    datos: ConsentimientoCreate,
  ): Promise<ConsentimientoOut> {
    await tick();
    if (!this.data.some((e) => e.id === id)) throw new ApiError(404, 'Estudiante no encontrado');
    const actual = this.obtenerOCrearConsentimiento(id);
    actual.aceptado = datos.aceptado ?? true;
    actual.version_politica = datos.version_politica ?? 'v1';
    actual.fecha_aceptacion = actual.aceptado ? new Date().toISOString() : null;
    return clone(actual);
  }

  async obtenerConsentimiento(id: number): Promise<ConsentimientoOut> {
    await tick();
    return clone(this.obtenerOCrearConsentimiento(id));
  }

  private obtenerOCrearConsentimiento(id: number): ConsentimientoOut {
    let actual = this.consentimientos.get(id);
    if (!actual) {
      actual = {
        id: ++this.seq,
        estudiante_id: id,
        aceptado: false,
        fecha_aceptacion: null,
        version_politica: 'v1',
        creado_en: new Date().toISOString(),
      };
      this.consentimientos.set(id, actual);
    }
    return actual;
  }

  async buscarExternos(): Promise<[]> {
    await tick();
    return []; // snapshot universitario pendiente (DB `uni_*` no poblada)
  }

  async importar(matricula: string): Promise<EstudianteOut> {
    await tick();
    const found = this.data.find((e) => e.matricula === matricula);
    if (!found) throw new ApiError(404, 'Alumno no encontrado en el snapshot');
    return clone(found);
  }
}
