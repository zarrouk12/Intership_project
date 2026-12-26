"""Configuration centrale de l'application (Pydantic Settings v2).

La production est le comportement par défaut : oublier une variable doit fermer une porte,
jamais en ouvrir une.
"""
from __future__ import annotations

from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

#: Clés publiées dans le dépôt ou sa documentation : elles ne protègent rien.
KNOWN_KEYS = {
    "dev-secret-key-change-me",
    "change-me-in-production",
    "change-me-in-production-please-use-a-long-random-string",
}
DEV_KEY = "cle-de-developpement-sans-aucune-valeur-secrete"
MIN_KEY_LENGTH = 32


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False, extra="ignore",
        hide_input_in_errors=True,
    )

    PROJECT_NAME: str = "Medicacom AOI Transformation"
    API_V1_PREFIX: str = "/api/v1"

    DATABASE_URL: str = "postgresql+psycopg2://odoo:odoo@localhost:5432/medicacom"

    # development | production
    ENVIRONMENT: str = "production"

    # --- Sessions ---
    SECRET_KEY: str = ""
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    SESSION_COOKIE: str = "medicacom_session"
    BCRYPT_ROUNDS: int = 12
    # Laisser vide : le cookie exige HTTPS partout sauf en développement.
    COOKIE_SECURE: bool | None = None

    # --- Protection de la connexion ---
    LOGIN_WINDOW_MINUTES: int = 15
    LOGIN_MAX_PER_ACCOUNT: int = 5
    LOGIN_MAX_PER_IP: int = 50
    # Adresses ou réseaux des proxys dont on croit l'en-tête X-Forwarded-For.
    TRUSTED_PROXIES: str = ""

    # Chaine separee par des virgules : evite tout decodage JSON implicite du .env
    BACKEND_CORS_ORIGINS: str = ""

    FIRST_SUPERUSER_EMAIL: str = "admin@medicacom.com"

    # --- Démonstration ---
    # Les deux conditions sont nécessaires pour lister les comptes à la connexion :
    # un environnement de développement et un choix explicite de l'exploitant.
    DEMO_MODE: bool = False
    # Mot de passe commun aux comptes du seed. Laisser vide pour ne jamais l'exposer.
    DEMO_PASSWORD: str = ""

    @model_validator(mode="after")
    def _check_secret(self) -> Settings:
        if self.is_development:
            self.SECRET_KEY = self.SECRET_KEY or DEV_KEY
            return self
        if self.SECRET_KEY in KNOWN_KEYS | {DEV_KEY} or len(self.SECRET_KEY) < MIN_KEY_LENGTH:
            raise ValueError(
                f"SECRET_KEY absente, publique ou trop courte ({MIN_KEY_LENGTH} caractères minimum). "
                "Générez-en une : python -c \"import secrets; print(secrets.token_urlsafe(48))\". "
                "Pour travailler en local, définissez ENVIRONMENT=development."
            )
        return self

    @property
    def is_development(self) -> bool:
        return self.ENVIRONMENT.strip().lower() in {"development", "dev", "local"}

    @property
    def demo_enabled(self) -> bool:
        return self.is_development and self.DEMO_MODE

    @property
    def cookie_secure(self) -> bool:
        return not self.is_development if self.COOKIE_SECURE is None else self.COOKIE_SECURE

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.BACKEND_CORS_ORIGINS.split(",") if o.strip()]

    @property
    def trusted_proxies(self) -> list[str]:
        return [p.strip() for p in self.TRUSTED_PROXIES.split(",") if p.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
