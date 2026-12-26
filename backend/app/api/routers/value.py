"""M10 - Coûts, bénéfices, mesures et ROI."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import Ctx, allow
from app.models.value import Benefit, Cost, Measurement
from app.schemas.value import (
    BenefitCreate,
    BenefitOut,
    BusinessCaseOut,
    CostCreate,
    CostOut,
    MeasurementCreate,
    MeasurementOut,
    PortfolioValueOut,
)
from app.services import value

router = APIRouter(prefix="/value", tags=["M10 - Valeur & ROI"])

READ, MANAGE = allow("finance.read"), allow("finance.manage")
Horizon = Annotated[int, Query(ge=1, le=10)]


@router.get("/costs", response_model=list[CostOut], dependencies=READ, summary="Lister les coûts")
def list_costs(ctx: Ctx, opportunity_id: int | None = None, project_id: int | None = None) -> list[Cost]:
    return value.list_lines(ctx, Cost, opportunity_id, project_id)


@router.post("/costs", response_model=CostOut, status_code=201, dependencies=MANAGE, summary="Ajouter un coût")
def create_cost(payload: CostCreate, ctx: Ctx) -> Cost:
    return value.add_line(ctx, Cost, payload.model_dump())


@router.get("/benefits", response_model=list[BenefitOut], dependencies=READ, summary="Lister les bénéfices")
def list_benefits(ctx: Ctx, opportunity_id: int | None = None, project_id: int | None = None) -> list[Benefit]:
    return value.list_lines(ctx, Benefit, opportunity_id, project_id)


@router.post("/benefits", response_model=BenefitOut, status_code=201, dependencies=MANAGE,
             summary="Ajouter un bénéfice attendu")
def create_benefit(payload: BenefitCreate, ctx: Ctx) -> Benefit:
    return value.add_line(ctx, Benefit, payload.model_dump())


@router.get("/measurements", response_model=list[MeasurementOut], dependencies=READ, summary="Relevés de KPI")
def list_measurements(ctx: Ctx, kpi_id: int | None = None) -> list[Measurement]:
    return value.list_measurements(ctx, kpi_id)


@router.post("/measurements", response_model=MeasurementOut, status_code=201, dependencies=MANAGE,
             summary="Enregistrer un relevé")
def create_measurement(payload: MeasurementCreate, ctx: Ctx) -> Measurement:
    return value.add_measurement(ctx, payload.model_dump())


@router.get("/business-case/{opportunity_id}", response_model=BusinessCaseOut, dependencies=READ,
            summary="Business case d'une opportunité (TCO, ROI, payback, impact P&L)")
def business_case(opportunity_id: int, ctx: Ctx, horizon_years: Horizon = 3) -> dict:
    return value.business_case(ctx, opportunity_id, horizon_years)


@router.get("/portfolio", response_model=PortfolioValueOut, dependencies=READ, summary="ROI consolidé")
def portfolio_value(ctx: Ctx, horizon_years: Horizon = 3) -> dict:
    return value.portfolio(ctx, horizon_years)


@router.get("/dashboard", dependencies=READ, summary="M11 - Écran Valeur & ROI")
def value_dashboard(ctx: Ctx, horizon_years: Horizon = 3) -> dict:
    return value.dashboard(ctx, horizon_years)
