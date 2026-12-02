import { Provider } from '@angular/core';
import { provideAuth } from '@nucleo/auth';
import { provideApiData } from './provide-api-data';
import { provideMockData } from './provide-mock-data';

export interface EntornoDatos {
  dataSource: 'api' | 'mock';
}

/**
 * Elige la fuente de datos y la autenticación en un solo punto. Con `'api'`
 * se registran los repositorios HTTP y `authGuard` queda activo; con `'mock'`
 * la app funciona sin backend para demos y pruebas.
 */
export function provideDatos(entorno: EntornoDatos): Provider[] {
  const api = entorno.dataSource === 'api';
  return [...(api ? provideApiData() : provideMockData()), ...provideAuth({ http: api })];
}
