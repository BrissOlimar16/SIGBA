from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.alertas.rutas import router as alertas_router
from app.asistencia.rutas import router as asistencia_router
from app.auditoria.rutas import router as auditoria_router
from app.auth.rutas import router as auth_router
from app.becas.rutas import router as becas_router
from app.catalogos.rutas import router as catalogos_router
from app.config import settings
from app.database import engine
from app.estudiantes.rutas import router as estudiantes_router
from app.facial.rutas import router as facial_router
from app.faltas.rutas import faltas_router, permisos_router
from app.faltas.scheduler import crear_scheduler, scheduler_habilitado
from app.reportes.rutas import router as reportes_router
from app.usuarios.rutas import router as usuarios_router


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    scheduler = None
    if scheduler_habilitado():
        scheduler = crear_scheduler()
        scheduler.start()
    try:
        yield
    finally:
        if scheduler is not None:
            scheduler.shutdown(wait=False)


app = FastAPI(
    title="Beca Alimentaria API",
    version="0.1.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(estudiantes_router)
app.include_router(catalogos_router)
app.include_router(becas_router)
app.include_router(faltas_router)
app.include_router(permisos_router)
app.include_router(facial_router)
app.include_router(asistencia_router)
app.include_router(alertas_router)
app.include_router(auditoria_router)
app.include_router(usuarios_router)
app.include_router(reportes_router)


@app.get("/")
def root() -> dict[str, str]:
    return {"servicio": "beca-alimentaria", "docs": "/api/docs"}


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/health")
def api_health() -> dict[str, str]:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        raise HTTPException(status_code=503, detail="Base de datos no disponible")
    return {"status": "ok", "db": "ok"}
