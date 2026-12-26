"""API des tests de bout en bout, sur une base neuve qui leur est réservée.

Lancé par Playwright : `python -m tests.e2e_server 8100`.
"""
from __future__ import annotations

import sys

from sqlalchemy.engine import make_url

from tests import database


def main(port: int) -> None:
    url = make_url(database.test_database_url())
    # Base distincte de celle de pytest : les deux suites peuvent tourner en même temps.
    name = url.database.removesuffix("_test") + "_e2e_test"
    database.use(url.set(database=name).render_as_string(hide_password=False))
    database.rebuild()

    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=port, log_level="warning")


if __name__ == "__main__":
    main(int(sys.argv[1]))
