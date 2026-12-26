"""Schemas M11 : agregations pour les tableaux de bord."""
from __future__ import annotations

from pydantic import BaseModel

from app.schemas.opportunity import MatrixPoint


class KpiCard(BaseModel):
    key: str
    label: str
    value: float
    unit: str | None = None
    hint: str | None = None
    trend: str | None = None
    tone: str = "neutral"


class PhaseBucket(BaseModel):
    code: str
    label: str
    count: int
    share: float


class PortfolioRow(BaseModel):
    id: int
    code: str
    title: str
    department_name: str | None = None
    ai_type: str | None = None
    ai_type_label: str | None = None
    phase: str
    phase_label: str
    status: str
    priority_score: float
    priority_rank: int | None = None
    wave: int | None = None
    expected_benefit_eur: float
    estimated_cost_eur: float
    risk_score: int


class PortfolioValue(BaseModel):
    projects: int
    horizon_years: int
    capex_eur: float
    opex_annual_eur: float
    tco_eur: float
    annual_benefit_eur: float
    cumulated_benefit_eur: float
    net_value_eur: float
    roi_percent: float
    average_payback_months: float | None = None


class DepartmentValue(BaseModel):
    department: str
    tco_eur: float
    annual_benefit_eur: float
    cumulated_benefit_eur: float
    count: int
    roi_percent: float


class RiskPoint(BaseModel):
    id: int
    title: str
    probability: int
    impact: int
    score: int
    severity: str
    opportunity_id: int | None = None


class DirectionDashboard(BaseModel):
    kpis: list[KpiCard]
    matrix: list[MatrixPoint]
    phases: list[PhaseBucket]
    top_priorities: list[PortfolioRow]
    readiness_global: float | None = None
    total_opportunities: int
    budget_eur: float
    value: PortfolioValue
    by_department: list[DepartmentValue]
    open_risks: list[RiskPoint]
