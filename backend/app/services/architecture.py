"""M6 - Référentiels d'architecture, KPI et croisements interservices."""
from __future__ import annotations

from typing import Any

from app.domain import crossing
from app.models.architecture import KPI, Application, DataSource, Process
from app.models.opportunity import Dependency, Opportunity
from app.models.organization import Department
from app.repositories.base import ScopedRepository
from app.repositories.scope import AccessScope
from app.services.context import Context

#: Référentiels partagés : (modèle, champ de référence, modèle référencé)
REFERENCES = {Process: ("department_id", Department), DataSource: ("application_id", Application)}


def list_all(ctx: Context, model) -> list:
    return ctx.repo.list(model, order_by=model.name)


def create_asset(ctx: Context, model, data: dict[str, Any]):
    field, target = REFERENCES.get(model, (None, None))
    if field and data.get(field) is not None:
        ctx.repo.get(target, data[field])
    return ctx.create(model, data)


# ----------------------------------------------------------------------------------- KPI
def list_kpis(ctx: Context, opportunity_id: int | None, department_id: int | None) -> list[KPI]:
    filters = [
        c == v for c, v in ((KPI.opportunity_id, opportunity_id), (KPI.department_id, department_id)) if v
    ]
    return ctx.repo.list(KPI, *filters, order_by=KPI.name)


def create_kpi(ctx: Context, data: dict[str, Any]) -> KPI:
    if data.get("department_id") is not None:
        ctx.repo.get(Department, data["department_id"])
    if data.get("opportunity_id") is not None:
        opportunity = ctx.repo.get_for_write(Opportunity, data["opportunity_id"])
        data["department_id"] = data.get("department_id") or opportunity.department_id
    ctx.scope.assert_covers(data.get("department_id"), "un KPI de ce département")
    return ctx.create(KPI, data)


def update_kpi(ctx: Context, kpi_id: int, changes: dict[str, Any]) -> KPI:
    return ctx.update(ctx.repo.get_for_write(KPI, kpi_id), changes)


# --------------------------------------------------------------------------- dépendances
def _whole_portfolio(ctx: Context) -> list[Opportunity]:
    """Les croisements n'ont de sens que sur tout le portefeuille : code, intitulé et phase
    y sont donc lisibles par tous. Les scores, eux, restent propres au périmètre."""
    everyone = AccessScope(ctx.user, ctx.organization_id, "organization", frozenset(), frozenset())
    return ScopedRepository(ctx.db, everyone).list(Opportunity, order_by=Opportunity.id)


def list_dependencies(ctx: Context, opportunity_id: int | None) -> list[Dependency]:
    filters = []
    if opportunity_id:
        filters.append(
            (Dependency.source_opportunity_id == opportunity_id)
            | (Dependency.target_opportunity_id == opportunity_id)
        )
    return ctx.repo.list(Dependency, *filters, order_by=Dependency.id)


def create_dependency(ctx: Context, data: dict[str, Any]) -> Dependency:
    ctx.repo.get_for_write(Opportunity, data["source_opportunity_id"])
    if data.get("target_opportunity_id") is not None:
        known = {o.id for o in _whole_portfolio(ctx)}
        if data["target_opportunity_id"] not in known:
            ctx.repo.get(Opportunity, data["target_opportunity_id"])
    return ctx.create(Dependency, data)


def delete_dependency(ctx: Context, dependency_id: int) -> None:
    dependency = ctx.repo.get(Dependency, dependency_id)
    ctx.repo.get_for_write(Opportunity, dependency.source_opportunity_id)
    ctx.delete(dependency)


def graph(ctx: Context) -> dict:
    result = crossing.dependency_graph(_whole_portfolio(ctx), ctx.repo.list(Dependency))
    for node in result["nodes"]:
        if not ctx.scope.covers(node["department_id"]):
            node["priority_score"] = None
    return result


def duplicates(ctx: Context, min_similarity: float) -> list[dict]:
    return crossing.detect_duplicates(
        _whole_portfolio(ctx), ctx.repo.list(Dependency), min_similarity=min_similarity
    )
