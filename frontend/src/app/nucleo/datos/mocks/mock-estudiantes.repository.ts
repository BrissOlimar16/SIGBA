import { ApiError, EstudianteCreate, EstudianteOut, EstudianteUpdate } from '@nucleo/dominio';
import { ESTUDIANTES_MOCK } from '@nucleo/datos/estudiantes.mock';
import { EstudiantesRepository } from '@nucleo/repositorios';
import { clone, tick } from './utils';

/** Implementación mock de `EstudiantesRepository`. Misma forma `EstudianteOut`. */
export class MockEstudiantesRepository implements EstudiantesRepository {
  private data: EstudianteOut[] = clone(ESTUDIANTES_MOCK);
  private seq = 1000;

  async listar(
    filtros: Parameters<EstudiantesRepository['listar']>[0] = {},
  ): Promise<EstudianteOut[]> {
    await tick();
    return clone(
      this.data.filter((e) => {
        const okMatricula =
          !filtros.matricula || e.matricula.toLowerCase().includes(filtros.matricula.toLowerCase());
        const okLector = !filtros.codigo_lector || e.codigo_lector === filtros.codigo_lector;
        const okActivo = filtros.activo === undefined || e.activo === filtros.activo;
        return okMatricula && okLector && okActivo;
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
