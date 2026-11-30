import { InjectionToken } from '@angular/core';
import {
  BajaRequest,
  CredencialCreate,
  EstudianteCreate,
  EstudianteExternoOut,
  EstudianteOut,
  EstudianteUpdate,
  FiltroEstudiantes,
} from '@nucleo/dominio';

/**
 * Contrato de acceso a estudiantes. Implementación mock ahora;
 * `HttpEstudiantesRepository` (fase posterior) lo implementa contra
 * `/api/estudiantes*`. Los componentes inyectan el token, no `HttpClient`.
 */
export interface EstudiantesRepository {
  listar(filtros?: FiltroEstudiantes): Promise<EstudianteOut[]>;
  obtener(id: number): Promise<EstudianteOut>;
  crear(datos: EstudianteCreate): Promise<EstudianteOut>;
  actualizar(id: number, datos: EstudianteUpdate): Promise<EstudianteOut>;
  darBaja(id: number, datos: BajaRequest): Promise<EstudianteOut>;
  reactivar(id: number): Promise<EstudianteOut>;
  registrarCredencial(id: number, datos: CredencialCreate): Promise<EstudianteOut>;
  buscarExternos(filtros?: {
    matricula?: string;
    nombres?: string;
    licenciatura_codigo?: string;
    periodo_codigo?: string;
    limite?: number;
  }): Promise<EstudianteExternoOut[]>;
  importar(matricula: string): Promise<EstudianteOut>;
}

export const ESTUDIANTES_REPOSITORY = new InjectionToken<EstudiantesRepository>(
  'ESTUDIANTES_REPOSITORY',
);
