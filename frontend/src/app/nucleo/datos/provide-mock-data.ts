import { Provider } from '@angular/core';
import {
  ALERTAS_REPOSITORY,
  ASISTENCIA_REPOSITORY,
  AUDITORIA_REPOSITORY,
  BECAS_REPOSITORY,
  CAFETERIAS_REPOSITORY,
  ESTUDIANTES_REPOSITORY,
  FACIAL_REPOSITORY,
  FALTAS_REPOSITORY,
  LISTA_ESPERA_REPOSITORY,
  PERIODOS_REPOSITORY,
  PERMISOS_REPOSITORY,
  ROSTROS_REPOSITORY,
  TIPOS_SERVICIO_REPOSITORY,
  USUARIOS_REPOSITORY,
} from '@nucleo/repositorios';
import { MockEstudiantesRepository } from './mocks/mock-estudiantes.repository';
import { MockFacialRepository } from './mocks/mock-facial.repository';
import {
  MockAsistenciaRepository,
  MockCafeteriasRepository,
  MockFaltasRepository,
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
    {
      provide: LISTA_ESPERA_REPOSITORY,
      useValue: {
        listar: async () => [],
        crear: async () => {
          throw new Error('pendiente');
        },
      },
    },
    {
      provide: ALERTAS_REPOSITORY,
      useValue: {
        listar: async () => [],
        marcarAtendida: async () => {
          throw new Error('pendiente');
        },
      },
    },
    { provide: AUDITORIA_REPOSITORY, useValue: { listar: async () => [] } },
    {
      provide: USUARIOS_REPOSITORY,
      useValue: {
        listar: async () => [],
        obtener: async () => {
          throw new Error('pendiente');
        },
      },
    },
    {
      provide: BECAS_REPOSITORY,
      useValue: {
        listar: async () => [],
        porEstudiante: async () => [],
        crear: async () => {
          throw new Error('pendiente');
        },
      },
    },
    { provide: ROSTROS_REPOSITORY, useValue: { porEstudiante: async () => [] } },
    { provide: FACIAL_REPOSITORY, useClass: MockFacialRepository },
    { provide: ASISTENCIA_REPOSITORY, useClass: MockAsistenciaRepository },
  ];
}
