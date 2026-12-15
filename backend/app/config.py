from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://becas:becas@db:5432/becas"
    jwt_secret: str = "cambia-esto-en-produccion"
    jwt_algorithm: str = "HS256"
    university_database_url: str
    university_admin_database_url: str | None = None
    access_token_minutes: int = 60
    refresh_token_days: int = 30
    superadmin_username: str | None = None
    superadmin_password: str | None = None
    superadmin_nombre: str | None = None
    cors_origins: str = "https://localhost"
    tz: str = "America/Mexico_City"
    scheduler_enabled: bool = True
    models_dir: str = "/app/models"
    face_match_threshold: float = 0.50
    liveness_logit_threshold: float = 0.0
    university_csv_dir: str

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
