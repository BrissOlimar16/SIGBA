/**
 * Config de entorno. `apiBaseUrl` + proxy `/api`. No secretos aquí.
 * `dataSource: 'api'` usa la API real; `'mock'` mantiene la demo offline.
 */
export const environment = {
  production: false,
  dataSource: 'api',
  apiBaseUrl: '/api',
  appName: 'SIGBA',
  appVersion: '1.0.0',
  universidad: 'Universidad de la Sierra Sur',
} as const;
