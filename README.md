# Beca Alimentaria

Sistema de control de beca alimentaria con reconocimiento facial y stack 100 % libre.

## Stack
- FastAPI + SQLAlchemy + Alembic + PostgreSQL
- Angular + Tailwind
- Docker Engine + Compose
- Caddy (HTTPS con certificado interno)
- YuNet + SFace + MiniFASNet (ONNX), sin servicios externos

## Inicio rápido (desarrollo)
1. `cp .env.example .env` y cambia `POSTGRES_PASSWORD` y `JWT_SECRET` (`openssl rand -hex 32`).
2. `./scripts/descargar_modelos.sh` (verifica los modelos incluidos en el repo).
3. `docker compose up -d --build`
4. `curl -k https://localhost/api/health`
5. Documentación de la API: `https://localhost/api/docs`

> Nota: con Docker Compose v5.6, si el build falla por `network: host`, construye con
> `docker build --allow=network.host --network=host --target dev -t sistema_de_becas_alimentarias-backend:latest ./backend`
> y continúa con `docker compose up -d --no-build`.

## Base de datos y registro de alumnos

Aplicar esquema y datos iniciales:

```bash
docker compose exec -T -w /app backend alembic upgrade head
docker compose exec -T -w /app backend env PYTHONPATH=/app python -m app.seed
```

Endpoints de alumnos (loguearse primero con `POST /api/auth/login` y enviar el token como `Authorization: Bearer <token>`):

- `GET /api/estudiantes`: lista con filtros `matricula`, `nombres`, `codigo_lector` y `activo`.
- `POST /api/estudiantes`: alta manual; crea la credencial `ficha` si se envía `codigo_lector`.
- `GET /api/estudiantes/{id}`: ficha individual.
- `PATCH /api/estudiantes/{id}`: edición de datos; la matrícula no es modificable.
- `POST /api/estudiantes/{id}/baja`: baja lógica con `{ "motivo": "..." }`; cancela las becas ocupadas, libera cupo y conserva el historial.
- `POST /api/estudiantes/{id}/reactivar`: reactivación con auditoría; restaura la última credencial válida si sigue disponible.
- `POST /api/estudiantes/{id}/credenciales`: reemplaza la credencial y conserva el historial. Un alumno inactivo debe reactivarse antes.
- `GET /api/estudiantes/externos`: búsqueda en el snapshot universitario.
- `POST /api/estudiantes/importar?matricula=...`: importa un alumno directamente desde el snapshot. La interfaz usa estos datos como precarga del wizard para completar beca y verificación.
- `POST /api/estudiantes/{id}/beca`: asigna o reasigna `{ "periodo_id": ..., "cafeteria_id": ... }` validando cupo.
- `POST /api/estudiantes/{id}/consentimiento`: registra o actualiza el consentimiento biométrico de la política indicada.
- `GET /api/estudiantes/{id}/consentimiento`: consulta el último consentimiento registrado.
- `GET /api/estudiantes/resolver-credencial?codigo=...&cafeteria_id=...`: valida el lector y la beca vigente. El rol `cafeteria` usa su cafetería asignada; un Admin puede elegir `cafeteria_id`.

Snapshot universitario:

1. Colocar los CSV en la ruta absoluta indicada por `UNIVERSITY_CSV_HOST_DIR` en `.env`.
2. Iniciar el servicio: `docker compose up -d --wait db_universidad`.
3. Importar:
   `docker compose exec -T -w /app backend env PYTHONPATH=/app python scripts/importar_csv_universidad.py`.
4. Probar `GET /api/estudiantes/externos?matricula=0001_25` y
   `POST /api/estudiantes/importar?matricula=0001_25`.

Catálogos, cupo y becas:

- `GET /api/cafeterias` y `GET /api/periodos`: catálogos activos.
- `PATCH /api/periodos/{periodo_id}`: edita nombre, fechas, `max_faltas`, `umbral_alerta` y estado con auditoría.
- `GET /api/periodos/{periodo_id}/parciales`: parciales configurados del periodo.
- `GET /api/periodos/{id}/cafeterias`: configuración de cupos por periodo.
- `PATCH /api/periodos/{periodo_id}/cafeterias/{cafeteria_id}/cupo`: actualiza el cupo con auditoría.
- `GET /api/cafeterias/{cafeteria_id}/horarios`: horarios de servicio por cafetería.
- `PATCH /api/cafeterias/{cafeteria_id}/horarios/{tipo_servicio_id}`: actualiza `hora_inicio` y `hora_fin` de una cafetería.
- `POST /api/becas`: alta de beca; si no hay cupo, crea una entrada en lista de espera y responde `409` con `{ "mensaje": "Cupo lleno", "lista_espera_id": ... }`.
- `GET /api/becas`: consulta con filtros `estudiante_id`, `periodo_id`, `cafeteria_id` y `estatus`.
- `POST /api/becas/{id}/cancelar`: cancela una beca con `{ "motivo": "..." }` y auditoría.
- `POST /api/lista-espera`, `GET /api/lista-espera` y `PATCH /api/lista-espera/{id}`: gestión de lista de espera.
- `POST /api/lista-espera/{id}/promover`: convierte una entrada `esperando` en beca activa con `{ "cafeteria_id": ... }`, validando alumno, periodo y cupo.

El cupo ocupado cuenta becas `activa` y `pendiente_baja`; las becas `cancelada` y `finalizada` liberan el lugar. La promoción exige que la matrícula de la entrada corresponda a un alumno registrado y activo.

Faltas y alertas:

- `POST /api/faltas/generar?tipo_servicio_id=...&fecha=YYYY-MM-DD&cafeteria_id=...`: genera las faltas del día para las becas activas. `fecha` y `cafeteria_id` son opcionales.
- `POST /api/faltas/anular-dia?fecha=YYYY-MM-DD&motivo=...&tipo_servicio_id=...`: anula las faltas de una fecha; `tipo_servicio_id` es opcional.
- `POST /api/permisos/{id}/rechazar`: rechaza un permiso pendiente (solo `superadmin`) sin modificar la falta.
- `GET /api/alertas?estatus=pendiente&tipo=riesgo`: lista alertas; el rol `cafeteria` solo ve las de su cafetería.
- `POST /api/alertas/{id}/atender`: marca una alerta como atendida con auditoría.
- `POST /api/alertas/{id}/confirmar-baja`: cancela la beca y atiende la alerta de baja en una sola operación; requiere `{ "motivo": "..." }`.
- `GET /api/asistencia/intentos`: intentos de verificación facial con filtros de fecha, cafetería, resultado y estudiante; alimenta la pantalla Casos.
- El planificador se ejecuta de lunes a viernes al cerrar la ventana de cada cafetería (`hora_fin` de su horario + 5 minutos), usa el horario global como respaldo, omite días inhábiles y se puede desactivar con `SCHEDULER_ENABLED=false`.
- El registro de asistencia y la contingencia rechazan intentos fuera del horario de servicio configurado para la cafetería.
- Solo cuentan para riesgo/baja las faltas `anulada = false` y `justificada = false`; la quinta crea alerta `riesgo`, la sexta crea alerta `baja` y cambia la beca a `pendiente_baja`.
- La generación es idempotente: no duplica faltas ni alertas si se ejecuta más de una vez para la misma fecha y servicio.

Usuarios, auditoría, días inhábiles y reportes:

- `GET /api/usuarios?rol=...&activo=...`: lista cuentas; solo `admin` y `superadmin`.
- `POST /api/usuarios`: alta de cuentas (solo `superadmin`); exige cafetería cuando el rol es `cafeteria`.
- `PATCH /api/usuarios/{id}`: edición de nombre, rol, cafetería, contraseña y estado. No permite autodesactivarse.
- `GET /api/auditoria?usuario_id=...&entidad=...&accion=...&fecha_desde=...&fecha_hasta=...&limite=...`: bitácora paginada por fecha descendente.
- `GET /api/dias-inhabiles?periodo_id=...`: días inhábiles del periodo; `POST` y `DELETE` requieren `admin`/`superadmin` y registran auditoría.
- `GET /api/reportes/periodos/{periodo_id}/pdf?cafeteria_id=...&parcial_id=...`: PDF por periodo con filtro opcional de cafetería y parcial, generado con WeasyPrint.

Configuración desde la interfaz:

- **Periodos** edita nombre, fechas, `max_faltas` y `umbral_alerta`, y muestra los parciales del periodo.
- **Configuración** edita los horarios de desayuno y comida por cafetería. Los parámetros faciales y de terminal son solo informativos y no se persisten.
- **Reportes** permite filtrar por periodo, parcial, cafetería y servicio.
- **Casos** muestra los intentos de verificación fallidos y duplicados; los intentos se conservan en `intentos_verificacion` para auditoría.

Pruebas:

```bash
docker compose exec -T -w /app backend env PYTHONPATH=/app python -m pytest -q -p no:cacheprovider tests
docker compose exec -T -w /app backend ruff check app tests
```

## Producción
`docker compose -f docker-compose.yml up -d --build`  (sin el archivo override).

## Frontend (desarrollo)
1. `cd frontend`
2. `npm install`
3. `npm start`

El servidor de desarrollo queda en `http://localhost:4200` y redirige `/api` al backend en `http://localhost:8000`.
Para compilar: `npm run build`; la salida queda en `frontend/dist/frontend`.

## Spike facial y calibración
Ver `scripts/spike_facial.py` y `scripts/calibrar.py`. Requieren Python 3.12 o superior.

## Licencias
Ver `THIRD_PARTY_NOTICES.md` y `docs/licencias.md`.
