# Frontend SIGBA

Frontend de SIGBA con **Angular 22**, **Tailwind CSS 4**, **TypeScript estricto** y **Vitest**. Componentes **standalone**, **`OnPush`**, **signals**, **`inject()`**, rutas **lazy**. UI en español (`src/app/nucleo/mensajes.es.ts`, `mensajes.es`), sin Angular Material (iconos SVG locales), Inter local (`@fontsource-variable/inter`). **Sin secretos** en el frontend.

## Estado actual

**Fase de mejora de frontend (sin integración real todavía).** Se ha reestructurado una maqueta funcional hacia una base sólida; **no se consume la API real aún**, pero está **preparada** para la siguiente fase:

- `provideHttpClient(withFetch(), withInterceptors([authInterceptor]))` registrado. **No se hace ninguna llamada real.**
- **Repositorios inyectados** (`nucleo/repositorios/*Repository`, `InjectionToken`): hoy `provideMockData()` registra `Mock*Repository`; en la **fase posterior** `{provide: X_REPOSITORY, useClass: HttpXRepository}` **sin tocar componentes**.
- **`AuthService` scaffolding deshabilitado** (`enabled=false`); `AUTH_REPOSITORY`, `authInterceptor` (no-op), `authGuard`, `rolGuard`, `provideAuth()`. `POST /api/auth/login|refresh|logout`, JWT `sub/rol/typ/exp`, roles `superadmin/admin/cafeteria`, refresh single-use; **sin `/api/auth/me`**.
- **Modelos de dominio** (`nucleo/dominio.ts`, snake_case backend `EstudianteOut`, `FaltaOut`, `PermisoOut`, `Rol`, `Estatus*`, `OrigenRegistro`, `TipoCredencial`, `NombreServicio`, `TipoServicioOut`, `ApiError`…) separados de **modelos de vista** (`nucleo/modelos.ts`, `AlumnoVista`, …). `nucleo/alumno-mapper.ts`.
- **`nucleo/datos/`** mocks + `provideMockData()`. **`mensajes.es` solo textos** (datos `fecha`,`usuario`,`rol`,`version`,`notificacion…`,`PAGINAS_GENERICAS`,`NAVEGACION` separados/placeholders). `nucleo/datos/paginas-genericas`. **`PaginaGenerica` no inventa filas.**
- **Proxy** `/api→http://localhost:8000` cableado. **`environment.ts`/`environment.prod.ts`** (`apiBaseUrl:'/api'`, `appVersion`, `universidad`; sin secretos). `proxy.conf.json`.
- **Proxy/CORS** listos para producción (Caddy). **`docs` backend** en repo.
- **`dist/frontend/browser`** salida de `npm run build` (Caddy).
- **`h1` dinámico**, fecha real (`DatePipe` `es`), periodo honesto, sin insignias falsas.
- **Formularios reales** `ReactiveForms`, validación (`codigo_lector` `^\d{10}$`, `EstudianteCreate`), `EstadoCarga/Vacio/Error/Confirmacion`, `aria-*`, `aria-live`, `sr-only`, `role`, `aria-current`, `track` estable. `DistintivoEstado` unificado. `TablaDatos` genérica + `@empty` + paginación real. `configuracion` alineada a backend (desayuno 07:30-12:00, comida 13:00-15:30, `max_faltas=6`, `umbral_alerta=5`).
- **`strict`** TS + sin `any`, `noPropertyAccessFromIndexSignature`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `strictInjectionParameters`, `strictInputAccessModifiers`. `OnPush`. `@for/@if/@switch/@empty`.
- **ESLint** (`@angular-eslint`, `typescript-eslint`) `npm run lint`; **Prettier**; scripts.

### Pendiente backend

`facial`, terminal real, `lista-espera`, `bajas/alertas`, `casos`, `justificaciones` (parcial `PermisosRepository` preparado), `periodos`, `reportes`, `usuarios`, `configuracion`, `bitacora`, `rechazar permiso`, `anular`, `externos/importar`, `cafeteria`, `faltas`/`rostro` embebidos, `/api/auth/me`, CRUD usuarios. Ver `Pendiente backend`. No se llama a endpoints inexistentes.

## Requisitos

Node compatible con Angular 22, npm 11+. `npm ci`.

## Ejecutar

```bash
npm start            # http://localhost:4200, proxy /api -> :8000 (no requiere backend en esta fase)
```

Rutas principales: `/terminal`, `/admin/inicio`, `/admin/alumnos`, `/admin/alumnos/nuevo`, `/admin/alumnos/:id`, `/admin/enrolamiento`, `/admin/lista-espera`, `/admin/bajas-alertas`, `/admin/casos`, `/admin/justificaciones`, `/admin/calendario`, `/admin/periodos`, `/admin/reportes`, `/admin/usuarios`, `/admin/configuracion`, `/admin/bitacora`. `/`→`/admin/inicio`, `**`.

## Comandos

```bash
npm run build            # dist/frontend/browser
npm test -- --watch=false
npm run lint
npm run typecheck
npx prettier --check .   # npm run format:check
npx prettier --write .   # npm run format
```

## Estructura

```text
src/app/
├─ nucleo/
│  ├─ modelos.ts            # VISTA
│  ├─ dominio.ts            # DOMINIO backend + ApiError
│  ├─ alumno-mapper.ts
│  ├─ mensajes.es.ts        # solo textos
│  ├─ datos/                # mocks + provideMockData
│  ├─ repositorios/         # XRepository + InjectionToken
│  ├─ auth/                 # AuthService, AuthRepository, TokenStorage, jwt
│  ├─ guards/               # authGuard, rolGuard
│  ├─ interceptores/        # authInterceptor (no-op)
│  └─ iconos/
├─ compartido/interfaz/     # shell, tabla, distintivo, estados, botón, panel…
├─ caracteristicas/         # una carpeta por pantalla
├─ app.routes.ts app.config.ts app.ts
src/environments/
proxy.conf.json
eslint.config.js
```

## Fase posterior (integración backend, NO en esta fase)

**Ya preparado:** `HttpEstudiantesRepository implements EstudianteRepository`, `HttpAuthRepository implements AuthRepository`, `provideHttpClient`, `ApiError`, `authInterceptor`, `AUTH_REPOSITORY`, `JustificacionesPagina` + `PermisosRepository`. **No registrado**; mocks. `provideHttpClientTesting` tests.

