import { InjectionToken } from '@angular/core';
import {
  BajaRequest,
  ConsentimientoCreate,
  ConsentimientoOut,
  CredencialCreate,
  CredencialResuelta,
  EstudianteCreate,
  EstudianteExternoOut,
  EstudianteOut,
  EstudianteUpdate,
  FiltroEstudiantes,
  RegistroEstudianteCreate,
  RegistroEstudianteOut,
} from '@nucleo/dominio';

/** Contrato de `/api/estudiantes*`. Los componentes inyectan el token, no `HttpClient`. */
export interface EstudiantesRepository {
  listar(filtros?: FiltroEstudiantes): Promise<EstudianteOut[]>;
  obtener(id: number): Promise<EstudianteOut>;
  crear(datos: EstudianteCreate): Promise<EstudianteOut>;
  registrar(datos: RegistroEstudianteCreate): Promise<RegistroEstudianteOut>;
  actualizar(id: number, datos: EstudianteUpdate): Promise<EstudianteOut>;
  darBaja(id: number, datos: BajaRequest): Promise<EstudianteOut>;
  reactivar(id: number): Promise<EstudianteOut>;
  registrarCredencial(id: number, datos: CredencialCreate): Promise<EstudianteOut>;
  resolverCredencial(codigo: string, cafeteriaId?: number): Promise<CredencialResuelta>;
  registrarConsentimiento(id: number, datos: ConsentimientoCreate): Promise<ConsentimientoOut>;
  obtenerConsentimiento(id: number): Promise<ConsentimientoOut>;
  buscarExternos(filtros?: {
    matricula?: string;
    nombres?: string;
    licenciatura_codigo?: string;
    periodo_codigo?: string;
    rfid?: string;
    limite?: number;
  }): Promise<EstudianteExternoOut[]>;
  importar(matricula: string): Promise<EstudianteOut>;
}

export const ESTUDIANTES_REPOSITORY = new InjectionToken<EstudiantesRepository>(
  'ESTUDIANTES_REPOSITORY',
);
