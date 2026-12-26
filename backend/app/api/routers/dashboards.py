"""M11 - Tableaux de bord."""
from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import Ctx, allow
from app.schemas.dashboard import DirectionDashboard, PortfolioRow
from app.services import dashboards, value

router = APIRouter(prefix="/dashboards", tags=["M11 - Tableaux de bord"])


@router.get("/direction", response_model=DirectionDashboard, dependencies=allow("dashboard.direction"),
            summary="Tableau de bord Direction")
def direction_dashboard(ctx: Ctx) -> dict:
    return dashboards.direction(ctx)


@router.get("/department", dependencies=allow("dashboard.department"),
            summary="Tableau de bord de département, borné au périmètre")
def department_dashboard(ctx: Ctx) -> dict:
    return dashboards.department(ctx)


@router.get("/portfolio", response_model=list[PortfolioRow], dependencies=allow("portfolio.read"),
            summary="Table du portefeuille")
def portfolio_table(ctx: Ctx) -> list[dict]:
    return dashboards.portfolio(ctx)


@router.get("/kpis", dependencies=allow("finance.read"), summary="Avancement des KPI vers leur cible")
def kpi_overview(ctx: Ctx) -> list[dict]:
    return value.kpis(ctx)
