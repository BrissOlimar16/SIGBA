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

Snapshot universitario:

1. Colocar los CSV en la ruta absoluta indicada por `UNIVERSITY_CSV_HOST_DIR` en `.env`.
2. Iniciar el servicio: `docker compose up -d --wait db_universidad`.
3. Importar:
   `docker compose exec -T -w /app backend env PYTHONPATH=/app python scripts/importar_csv_universidad.py`.
4. Probar `GET /api/estudiantes/externos?matricula=0001_25` y
   `POST /api/estudiantes/importar?matricula=0001_25`.

Catálogos, cupo y becas:

- `GET /api/cafeterias` y `GET /api/periodos`: catálogos activos.
- `GET /api/periodos/{id}/cafeterias`: configuración de cupos por periodo.
- `PATCH /api/periodos/{periodo_id}/cafeterias/{cafeteria_id}/cupo`: actualiza el cupo con auditoría.
- `POST /api/becas`: alta de beca; si no hay cupo, crea una entrada en lista de espera y responde `409` con `{ "mensaje": "Cupo lleno", "lista_espera_id": ... }`.
- `GET /api/becas`: consulta con filtros `periodo_id`, `cafeteria_id` y `estatus`.
- `POST /api/becas/{id}/cancelar`: cancela una beca con `{ "motivo": "..." }` y auditoría.
- `POST /api/lista-espera`, `GET /api/lista-espera` y `PATCH /api/lista-espera/{id}`: gestión de lista de espera.
- `POST /api/lista-espera/{id}/promover`: convierte una entrada `esperando` en beca activa con `{ "cafeteria_id": ... }`, validando alumno, periodo y cupo.

El cupo ocupado cuenta becas `activa` y `pendiente_baja`; las becas `cancelada` y `finalizada` liberan el lugar. La promoción exige que la matrícula de la entrada corresponda a un alumno registrado y activo.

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
