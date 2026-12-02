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
  HttpAsistenciaRepository,
  HttpBecasRepository,
  HttpCafeteriasRepository,
  HttpEstudiantesRepository,
  HttpFacialRepository,
  HttpFaltasRepository,
  HttpListaEsperaRepository,
  HttpPeriodosRepository,
  HttpPermisosRepository,
  HttpRostrosRepository,
  LISTA_ESPERA_REPOSITORY,
  PERIODOS_REPOSITORY,
  PERMISOS_REPOSITORY,
  ROSTROS_REPOSITORY,
  TIPOS_SERVICIO_REPOSITORY,
  USUARIOS_REPOSITORY,
} from '@nucleo/repositorios';

/** Repositorios HTTP para los endpoints disponibles; vacío para los que no existen. */
export function provideApiData(): Provider[] {
  return [
    { provide: ESTUDIANTES_REPOSITORY, useClass: HttpEstudiantesRepository },
    { provide: FALTAS_REPOSITORY, useClass: HttpFaltasRepository },
    { provide: PERMISOS_REPOSITORY, useClass: HttpPermisosRepository },
    { provide: CAFETERIAS_REPOSITORY, useClass: HttpCafeteriasRepository },
    { provide: PERIODOS_REPOSITORY, useClass: HttpPeriodosRepository },
    { provide: LISTA_ESPERA_REPOSITORY, useClass: HttpListaEsperaRepository },
    { provide: BECAS_REPOSITORY, useClass: HttpBecasRepository },
    { provide: ASISTENCIA_REPOSITORY, useClass: HttpAsistenciaRepository },
    { provide: FACIAL_REPOSITORY, useClass: HttpFacialRepository },
    {
      provide: TIPOS_SERVICIO_REPOSITORY,
      useValue: {
        listar: async () => {
          throw new Error('Pendiente de backend: tipos de servicio.');
        },
      },
    },
    { provide: ROSTROS_REPOSITORY, useClass: HttpRostrosRepository },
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
  ];
}
