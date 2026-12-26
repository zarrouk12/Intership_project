"""Bases jetables des tests : jamais celle de développement."""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import dotenv_values
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

ROOT = Path(__file__).resolve().parent.parent


def test_database_url() -> str:
    """TEST_DATABASE_URL ; à défaut, la base de développement suffixée par `_test`."""
    explicit = os.environ.get("TEST_DATABASE_URL")
    if explicit:
        return explicit
    url = make_url(
        os.environ.get("DATABASE_URL")
        or dotenv_values(ROOT / ".env").get("DATABASE_URL")
        or "postgresql+psycopg2://odoo:odoo@localhost:5432/medicacom"
    )
    return url.set(database=f"{url.database}_test").render_as_string(hide_password=False)


test_database_url.__test__ = False  # un utilitaire, pas un test à collecter


def use(url: str) -> None:
    """À appeler avant tout import de l'application : le moteur SQLAlchemy est construit à l'import."""
    os.environ["DATABASE_URL"] = url
    os.environ["ENVIRONMENT"] = "development"
    os.environ["DEMO_MODE"] = "true"
    os.environ["DEMO_PASSWORD"] = "medicacom2026"
    os.environ["BCRYPT_ROUNDS"] = "4"


def rebuild() -> None:
    """Reconstruit la base courante : vide, migrée par Alembic, puis peuplée par le seed."""
    from alembic.config import Config

    from alembic import command
    from app import seed

    url = make_url(os.environ["DATABASE_URL"])
    assert url.database.endswith("_test"), "Refus de reconstruire une base qui n'est pas de test."
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as connection:
        connection.execute(text(f'DROP DATABASE IF EXISTS "{url.database}" WITH (FORCE)'))
        connection.execute(text(f'CREATE DATABASE "{url.database}"'))
    admin.dispose()

    config = Config(str(ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(ROOT / "alembic"))
    command.upgrade(config, "head")
    seed.run()
