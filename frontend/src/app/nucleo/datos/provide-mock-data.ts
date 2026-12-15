import { Provider } from '@angular/core';
import {
  ALERTAS_REPOSITORY,
  ASISTENCIA_REPOSITORY,
  AUDITORIA_REPOSITORY,
  BECAS_REPOSITORY,
  CAFETERIAS_REPOSITORY,
  DIAS_INHABILES_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
  FACIAL_REPOSITORY,
  FALTAS_REPOSITORY,
  INTENTOS_REPOSITORY,
  LISTA_ESPERA_REPOSITORY,
  PERIODOS_REPOSITORY,
  PERMISOS_REPOSITORY,
  REPORTES_REPOSITORY,
  ROSTROS_REPOSITORY,
  TIPOS_SERVICIO_REPOSITORY,
  USUARIOS_REPOSITORY,
} from '@nucleo/repositorios';
import { MockEstudiantesRepository } from './mocks/mock-estudiantes.repository';
import { MockFacialRepository } from './mocks/mock-facial.repository';
import {
  MockAsistenciaRepository,
  MockBecasRepository,
  MockCafeteriasRepository,
  MockFaltasRepository,
  MockIntentosRepository,
  MockListaEsperaRepository,
  MockPeriodosRepository,
  MockPermisosRepository,
  MockTiposServicioRepository,
} from './mocks/mock-otros.repository';

/** Registra implementaciones MOCK de los repositorios para tests y maqueta. */
export function provideMockData(): Provider[] {
  return [
    { provide: ESTUDIANTES_REPOSITORY, useClass: MockEstudiantesRepository },
    { provide: FALTAS_REPOSITORY, useClass: MockFaltasRepository },
    { provide: PERMISOS_REPOSITORY, useClass: MockPermisosRepository },
    { provide: CAFETERIAS_REPOSITORY, useClass: MockCafeteriasRepository },
    { provide: TIPOS_SERVICIO_REPOSITORY, useClass: MockTiposServicioRepository },
    { provide: PERIODOS_REPOSITORY, useClass: MockPeriodosRepository },
    { provide: LISTA_ESPERA_REPOSITORY, useClass: MockListaEsperaRepository },
    { provide: BECAS_REPOSITORY, useClass: MockBecasRepository },
    {
      provide: ALERTAS_REPOSITORY,
      useValue: {
        listar: async () => [],
        marcarAtendida: async () => {
          throw new Error('Sin datos mock de alertas');
        },
        confirmarBaja: async () => {
          throw new Error('Sin datos mock de alertas');
        },
      },
    },
    { provide: AUDITORIA_REPOSITORY, useValue: { listar: async () => [], listarPorEntidad: async () => [] } },
    {
      provide: USUARIOS_REPOSITORY,
      useValue: {
        listar: async () => [],
        obtener: async () => {
          throw new Error('Sin datos mock de usuarios');
        },
        crear: async () => {
          throw new Error('Sin datos mock de usuarios');
        },
        actualizar: async () => {
          throw new Error('Sin datos mock de usuarios');
        },
      },
    },
    {
      provide: DIAS_INHABILES_REPOSITORY,
      useValue: {
        listar: async () => [],
        crear: async () => {
          throw new Error('Sin datos mock de días inhábiles');
        },
        eliminar: async () => undefined,
      },
    },
    {
      provide: REPORTES_REPOSITORY,
      useValue: {
        descargarPdf: async () => new Blob([], { type: 'application/pdf' }),
      },
    },
    { provide: ROSTROS_REPOSITORY, useValue: { porEstudiante: async () => [] } },
    { provide: FACIAL_REPOSITORY, useClass: MockFacialRepository },
    { provide: ASISTENCIA_REPOSITORY, useClass: MockAsistenciaRepository },
    { provide: INTENTOS_REPOSITORY, useClass: MockIntentosRepository },
  ];
}
