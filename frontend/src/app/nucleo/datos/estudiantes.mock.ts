import { EstudianteOut } from '@nucleo/dominio';

/**
 * Mock tipado `EstudianteOut`. Reemplazado en la fase posterior por
 * `HttpEstudiantesRepository` contra `GET /api/estudiantes`. `faltas`, `rostro`
 * y `cafeteria` NO forman parte de `EstudianteOut`.
 */
export const ESTUDIANTES_MOCK: EstudianteOut[] = [
  {
    id: 1,
    matricula: '202410284',
    nombres: 'María Fernanda',
    apellidos: 'García López',
    carrera_codigo: 'MED',
    carrera_nombre: 'Medicina',
    contacto: null,
    codigo_lector: '1234567890',
    origen: 'manual',
    verificado_externo: false,
    activo: true,
  },
  {
    id: 2,
    matricula: '202310156',
    nombres: 'José Luis',
    apellidos: 'Hernández Ruiz',
    carrera_codigo: 'IC',
    carrera_nombre: 'Ingeniería Civil',
    contacto: null,
    codigo_lector: '1234567891',
    origen: 'externo',
    verificado_externo: true,
    activo: true,
  },
  {
    id: 3,
    matricula: '202510492',
    nombres: 'Ana Paula',
    apellidos: 'Martínez Cruz',
    carrera_codigo: 'ENF',
    carrera_nombre: 'Enfermería',
    contacto: null,
    codigo_lector: null,
    origen: 'manual',
    verificado_externo: false,
    activo: true,
  },
  {
    id: 4,
    matricula: '202210087',
    nombres: 'Carlos Eduardo',
    apellidos: 'Pérez Díaz',
    carrera_codigo: 'DER',
    carrera_nombre: 'Derecho',
    contacto: null,
    codigo_lector: '1234567893',
    origen: 'externo',
    verificado_externo: true,
    activo: false,
  },
  {
    id: 5,
    matricula: '202410318',
    nombres: 'Sofía Isabel',
    apellidos: 'López Santiago',
    carrera_codigo: 'ARQ',
    carrera_nombre: 'Arquitectura',
    contacto: null,
    codigo_lector: '1234567894',
    origen: 'manual',
    verificado_externo: false,
    activo: true,
  },
];
