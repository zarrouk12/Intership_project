"""M10 - Coûts, gains, mesures et retour sur investissement."""
from __future__ import annotations

from typing import Any

from app.domain.value import aggregate_portfolio_value, compute_value, kpi_progress
from app.models.architecture import KPI
from app.models.opportunity import Opportunity
from app.models.project import Project
from app.models.value import Benefit, Cost, Measurement
from app.services.context import Context
from app.services.opportunities import refresh_status
from app.services.projects import check_parents


def list_lines(ctx: Context, model, opportunity_id: int | None, project_id: int | None) -> list:
    filters = [
        c == v for c, v in ((model.opportunity_id, opportunity_id), (model.project_id, project_id)) if v
    ]
    return ctx.repo.list(model, *filters, order_by=model.id)


def add_line(ctx: Context, model, data: dict[str, Any]) -> Cost | Benefit:
    check_parents(ctx, data)
    if data.get("kpi_id") is not None:
        ctx.repo.get(KPI, data["kpi_id"])
    line = ctx.create(model, data)
    if line.opportunity_id:
        refresh_status(ctx, ctx.repo.get(Opportunity, line.opportunity_id))
        ctx.db.flush()
    return line


def list_measurements(ctx: Context, kpi_id: int | None) -> list[Measurement]:
    filters = [Measurement.kpi_id == kpi_id] if kpi_id else []
    return ctx.repo.list(Measurement, *filters, order_by=(Measurement.measured_on, Measurement.id))


def add_measurement(ctx: Context, data: dict[str, Any]) -> Measurement:
    kpi = ctx.repo.get_for_write(KPI, data["kpi_id"])
    if data.get("project_id") is not None:
        ctx.repo.get_for_write(Project, data["project_id"])
    measurement = ctx.create(Measurement, data, audit=False)
    # Un relevé antidaté complète l'historique sans écraser la valeur courante.
    latest = max(list_measurements(ctx, kpi.id), key=lambda m: (m.measured_on, m.id))
    kpi.current_value = latest.value
    ctx.db.flush()
    ctx.log(
        "measure",
        kpi,
        new_value={"value": data["value"], "measured_on": data["measured_on"].isoformat()},
    )
    return measurement


def business_case(ctx: Context, opportunity_id: int, horizon_years: int) -> dict:
    ctx.repo.get(Opportunity, opportunity_id)
    costs = list_lines(ctx, Cost, opportunity_id, None)
    benefits = list_lines(ctx, Benefit, opportunity_id, None)
    return {**compute_value(costs, benefits, horizon_years).as_dict(), "costs": costs, "benefits": benefits}


def portfolio(ctx: Context, horizon_years: int = 3) -> dict:
    return aggregate_portfolio_value(ctx.repo.value_by_opportunity(horizon_years).values())


def kpis(ctx: Context) -> list[dict]:
    """KPI du périmètre, avec leurs relevés du plus ancien au plus récent."""
    history: dict[int, list[dict]] = {}
    for m in list_measurements(ctx, None):
        history.setdefault(m.kpi_id, []).append({"date": m.measured_on.isoformat(), "value": m.value})
    return [{**kpi_progress(k), "history": history.get(k.id, [])} for k in ctx.repo.list(KPI, order_by=KPI.id)]


def by_department(ctx: Context, summaries: dict) -> list[dict]:
    departments: dict[str, list] = {}
    for row in ctx.repo.rows():
        if row.id in summaries:
            departments.setdefault(row.department_name or "Non affecté", []).append(summaries[row.id])
    result = []
    for name, items in departments.items():
        total = aggregate_portfolio_value(items)
        result.append(
            {
                "department": name,
                "tco_eur": round(total["tco_eur"]),
                "annual_benefit_eur": round(total["annual_benefit_eur"]),
                "cumulated_benefit_eur": round(total["cumulated_benefit_eur"]),
                "count": total["projects"],
                "roi_percent": total["roi_percent"],
            }
        )
    return sorted(result, key=lambda d: -d["annual_benefit_eur"])


def dashboard(ctx: Context, horizon_years: int) -> dict:
    summaries = ctx.repo.value_by_opportunity(horizon_years)
    ranking: list[dict] = []
    for row in ctx.repo.rows():
        summary = summaries.get(row.id)
        if summary is None:
            continue
        ranking.append(
            {
                "id": row.id,
                "code": row.code,
                "title": row.title,
                "department_name": row.department_name,
                "tco_eur": round(summary.tco_eur),
                "annual_benefit_eur": round(summary.annual_benefit_eur),
                "roi_percent": round(summary.roi_percent, 1),
                "payback_months": round(summary.payback_months, 1) if summary.payback_months else None,
            }
        )
    return {
        "portfolio": aggregate_portfolio_value(summaries.values()),
        "kpis": [k for k in kpis(ctx) if k["baseline_value"] is not None],
        "by_department": by_department(ctx, summaries),
        "roi_ranking": sorted(ranking, key=lambda r: -r["roi_percent"])[:12],
    }
