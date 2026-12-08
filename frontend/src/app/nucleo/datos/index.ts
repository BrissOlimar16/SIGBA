export { NAVEGACION, navegacionVisible } from './navegacion';
export { METRICAS } from './metricas';
export { PAGINAS_GENERICAS } from './paginas-genericas';
export { ENTREGAS_DESAYUNO, ENTREGAS_COMIDA } from './entregas';
export { ESTUDIANTES_MOCK } from './estudiantes.mock';
export { provideMockData } from './provide-mock-data';
export { provideApiData } from './provide-api-data';
export { provideDatos } from './provide-datos';
export type { EntornoDatos } from './provide-datos';

/** Alias de compatibilidad temporal. Migrar consumidores a `ESTUDIANTES_MOCK`. */
export { ESTUDIANTES_MOCK as ALUMNOS } from './estudiantes.mock';
