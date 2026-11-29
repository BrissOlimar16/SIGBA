/** Config de entorno. `apiBaseUrl` + proxy `/api`. No secretos aquí. */
export const environment = {
  production: false,
  apiBaseUrl: '/api',
  appName: 'SIGBA',
  appVersion: '1.0.0',
  universidad: 'Universidad de la Sierra Sur',
} as const;
