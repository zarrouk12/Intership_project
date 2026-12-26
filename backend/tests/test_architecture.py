"""Les couches ne se contournent pas : routes -> services -> dépôts et domaine -> modèles."""
from __future__ import annotations

import ast
from pathlib import Path

import pytest

APP = Path(__file__).resolve().parent.parent / "app"


def _imports(path: Path) -> set[str]:
    modules = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            modules |= {alias.name for alias in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module:
            modules |= {f"{node.module}.{alias.name}" for alias in node.names}
    return modules


def _files(folder: str):
    return [pytest.param(p, id=p.stem) for p in sorted((APP / folder).glob("*.py"))]


def _offending(path: Path, *prefixes: str) -> set[str]:
    return {m for m in _imports(path) if m.startswith(prefixes)}


@pytest.mark.parametrize("path", _files("api/routers"))
def test_une_route_ne_touche_ni_a_la_base_ni_aux_regles(path):
    assert not _offending(path, "sqlalchemy", "app.repositories", "app.domain")


@pytest.mark.parametrize("path", _files("services"))
def test_un_service_ignore_http_et_n_ecrit_pas_de_requete(path):
    interdits = ("fastapi", "starlette", "app.api", "sqlalchemy.select", "sqlalchemy.delete", "sqlalchemy.update")
    assert not _offending(path, *interdits)
    assert ".execute(" not in path.read_text(encoding="utf-8")


@pytest.mark.parametrize("path", _files("domain"))
def test_le_domaine_ne_depend_que_de_lui_meme(path):
    code = path.read_text(encoding="utf-8").replace(
        "if TYPE_CHECKING:\n    from app.models.diagnostic import Assessment, AssessmentResponse", ""
    )
    imports = {
        f"{n.module}" for n in ast.walk(ast.parse(code)) if isinstance(n, ast.ImportFrom) and n.module
    }
    assert all(m.startswith(("app.domain", "app.core.errors")) for m in imports if m.startswith("app."))
    assert not any(m.startswith(("sqlalchemy", "fastapi")) for m in imports)
