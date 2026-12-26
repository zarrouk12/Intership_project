"""Lectures agrégées du portefeuille : une requête par question, jamais de table entière."""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import Integer, case, cast, func, select
from sqlalchemy.dialects.postgresql import insert

from app.domain.scoring import CRITERION_LABELS
from app.domain.value import ValueSummary, summarize
from app.models.governance import CodeSequence
from app.models.opportunity import AIRecommendation, Opportunity
from app.models.organization import Department
from app.models.project import Project, Risk
from app.models.value import Benefit, Cost
from app.repositories.base import ScopedRepository

CRITICAL_RISK = 16


@dataclass(frozen=True)
class PortfolioRow:
    id: int
    code: str
    title: str
    department_name: str | None
    ai_type: str | None
    ai_type_label: str | None
    phase: str
    status: str
    priority_score: float
    priority_rank: int | None
    wave: int | None
    impact_business: float
    feasibility: float
    expected_benefit_eur: float
    estimated_cost_eur: float
    risk_score: int


class PortfolioRepository(ScopedRepository):
    def rows(self) -> list[PortfolioRow]:
        """Opportunités visibles, de la plus à la moins prioritaire."""
        worst = (
            select(Risk.opportunity_id, func.max(Risk.probability * Risk.impact).label("score"))
            .where(Risk.organization_id == self.scope.organization_id)
            .group_by(Risk.opportunity_id)
            .subquery()
        )
        o = Opportunity
        stmt = (
            self.scoped(o)
            .outerjoin(Department, Department.id == o.department_id)
            .outerjoin(AIRecommendation, AIRecommendation.opportunity_id == o.id)
            .outerjoin(worst, worst.c.opportunity_id == o.id)
            .order_by(o.priority_score.desc(), o.id)
            .with_only_columns(
                o.id, o.code, o.title, Department.name, AIRecommendation.ai_type,
                AIRecommendation.ai_type_label, o.phase, o.status, o.priority_score,
                o.priority_rank, o.wave, o.impact_business, o.feasibility,
                o.expected_benefit_eur, o.estimated_cost_eur,
                func.coalesce(worst.c.score, o.risk_probability * o.risk_impact),
            )
        )
        return [PortfolioRow(*row) for row in self.db.execute(stmt)]

    def value_by_opportunity(self, horizon_years: int = 3) -> dict[int, ValueSummary]:
        """Business case de chaque opportunité chiffrée du périmètre."""
        visible = self._ids(Opportunity)
        costs = self.db.execute(
            select(
                Cost.opportunity_id,
                func.sum(case((Cost.recurring, 0.0), else_=Cost.amount_eur)),
                func.sum(case((Cost.recurring, Cost.amount_eur), else_=0.0)),
            )
            .where(Cost.opportunity_id.in_(visible))
            .group_by(Cost.opportunity_id)
        )
        totals = {row[0]: [row[1], row[2], 0.0] for row in costs}
        benefits = self.db.execute(
            select(
                Benefit.opportunity_id,
                func.sum(Benefit.annual_amount_eur * func.coalesce(Benefit.realization_rate, 1.0)),
            )
            .where(Benefit.opportunity_id.in_(visible))
            .group_by(Benefit.opportunity_id)
        )
        for opportunity_id, amount in benefits:
            totals.setdefault(opportunity_id, [0.0, 0.0, 0.0])[2] = amount
        return {
            opportunity_id: summarize(capex, opex, benefit, horizon_years)
            for opportunity_id, (capex, opex, benefit) in totals.items()
        }

    def budget(self) -> tuple[float, float]:
        """(budget, engagé) des projets du périmètre."""
        row = self.db.execute(
            self.scoped(Project).with_only_columns(
                func.coalesce(func.sum(Project.budget_eur), 0.0),
                func.coalesce(func.sum(Project.committed_eur), 0.0),
            )
        ).one()
        return float(row[0]), float(row[1])

    def risk_counts(self) -> dict[str, int]:
        critical = Risk.probability * Risk.impact >= CRITICAL_RISK
        row = self.db.execute(
            self.scoped(Risk).with_only_columns(
                func.count().filter(critical).label("critical"),
                func.count().filter(critical, Risk.status == "en_attente").label("critical_pending"),
                func.count().filter(Risk.status == "ouvert").label("open"),
            )
        ).one()
        return dict(row._mapping)

    def criteria_average(self) -> dict[str, float]:
        """Moyenne de chaque critère sur les opportunités déjà notées du périmètre."""
        columns = [getattr(Opportunity, name) for name in CRITERION_LABELS]
        row = self.db.execute(
            self.scoped(Opportunity)
            .where(sum(columns) > 0)
            .with_only_columns(*(func.avg(column).label(column.key) for column in columns))
        ).one()
        return {key: round(float(value or 0.0), 1) for key, value in row._mapping.items()}

    def size(self) -> int:
        """Taille du portefeuille de l'organisation, dénominateur du rang affiché."""
        return self.db.scalar(self.tenant(Opportunity).with_only_columns(func.count())) or 0

    def is_costed(self, opportunity_id: int) -> bool:
        return any(
            self.first(model, model.opportunity_id == opportunity_id) is not None
            for model in (Cost, Benefit)
        )


def next_code(db, organization_id: int, model, prefix: str, year: int) -> str:
    """Attribue le prochain code. L'UPSERT est atomique : deux créations simultanées ne
    reçoivent jamais le même numéro, et un code supprimé n'est pas redistribué."""
    stem = f"{prefix}-{year}-"
    in_use = (
        db.scalar(
            select(func.max(cast(func.substring(model.code, r"(\d+)$"), Integer))).where(
                model.organization_id == organization_id, model.code.like(f"{stem}%")
            )
        )
        or 0
    )
    stmt = insert(CodeSequence).values(
        organization_id=organization_id, prefix=prefix, year=year, last_value=in_use + 1
    )
    stmt = stmt.on_conflict_do_update(
        index_elements=["organization_id", "prefix", "year"],
        set_={"last_value": func.greatest(CodeSequence.last_value + 1, stmt.excluded.last_value)},
    ).returning(CodeSequence.last_value)
    return f"{stem}{db.scalar(stmt):03d}"
