"""M11 - Tableaux de bord. Les totaux viennent d'agrégats SQL, bornés au périmètre."""
from __future__ import annotations

from collections import Counter

from app.domain.scoring import matrix_points
from app.domain.value import aggregate_portfolio_value
from app.domain.vocabulary import OpportunityStatus, Phase, ProjectStatus
from app.models.organization import Department
from app.models.project import Project, Risk
from app.repositories.portfolio import PortfolioRow
from app.services import diagnostic, value
from app.services.context import Context


def _amount(amount: float) -> str:
    """Montant compact à la française : 3,1 M€, 240 k€."""
    if abs(amount) >= 1_000_000:
        return f"{amount / 1_000_000:.1f}".replace(".", ",") + " M€"
    if abs(amount) >= 1_000:
        return f"{amount / 1_000:.0f} k€"
    return f"{amount:.0f} €"


def _card(key: str, label: str, amount: float, hint: str, *, unit: str | None = None, tone="neutral") -> dict:
    return {"key": key, "label": label, "value": float(amount), "unit": unit, "hint": hint, "tone": tone}


def _row(row: PortfolioRow) -> dict:
    return {
        "id": row.id,
        "code": row.code,
        "title": row.title,
        "department_name": row.department_name,
        "ai_type": row.ai_type,
        "ai_type_label": row.ai_type_label,
        "phase": row.phase,
        "phase_label": Phase.LABELS[row.phase],
        "status": row.status,
        "priority_score": round(row.priority_score, 1),
        "priority_rank": row.priority_rank,
        "wave": row.wave,
        "expected_benefit_eur": row.expected_benefit_eur,
        "estimated_cost_eur": row.estimated_cost_eur,
        "risk_score": row.risk_score,
    }


def _phases(rows: list[PortfolioRow]) -> list[dict]:
    counts = Counter(row.phase for row in rows)
    total = len(rows) or 1
    return [
        {
            "code": code,
            "label": Phase.LABELS[code],
            "count": counts[code],
            "share": round(counts[code] / total * 100, 1),
        }
        for code in Phase.ALL
    ]


def _open_risks(ctx: Context) -> list[dict]:
    """Risques encore à traiter, avec les deux axes de la carte probabilité × impact."""
    risks = ctx.repo.list(
        Risk,
        Risk.status.in_(("ouvert", "en_attente")),
        order_by=((Risk.probability * Risk.impact).desc(), Risk.id),
    )
    return [
        {
            "id": r.id, "title": r.title, "probability": r.probability, "impact": r.impact,
            "score": r.score, "severity": r.severity, "opportunity_id": r.opportunity_id,
        }
        for r in risks
    ]


def matrix(ctx: Context) -> list[dict]:
    return matrix_points(ctx.repo.rows())


def portfolio(ctx: Context) -> list[dict]:
    return [_row(row) for row in ctx.repo.rows()]


def direction(ctx: Context) -> dict:
    rows = ctx.repo.rows()
    summaries = ctx.repo.value_by_opportunity()
    totals = aggregate_portfolio_value(summaries.values())
    risks = ctx.repo.risk_counts()
    readiness = diagnostic.readiness(ctx)

    budget, committed = ctx.repo.budget()
    if budget == 0.0:
        budget, committed = sum(r.estimated_cost_eur for r in rows), totals["tco_eur"]
    active = [r for r in rows if r.status != OpportunityStatus.REJECTED]
    testing = sum(r.phase in (Phase.POC, Phase.PILOT) for r in active)
    payback = totals["average_payback_months"]

    return {
        "kpis": [
            _card("active_projects", "Initiatives actives", len(active), f"{testing} en POC ou en pilote"),
            _card(
                "investment", "Investissement engagé", round(committed),
                f"sur {_amount(budget)} budgétés", unit="EUR",
            ),
            _card(
                "roi", "ROI du portefeuille", totals["roi_percent"],
                f"Récupéré en {payback:.0f} mois en moyenne" if payback else "Récupération non calculée",
                unit="%", tone="positive",
            ),
            _card(
                "critical_risks", "Risques critiques", risks["critical"],
                f"{risks['critical_pending']} en attente de validation", tone="negative",
            ),
        ],
        "matrix": matrix_points(rows),
        "phases": _phases(rows),
        "top_priorities": [_row(row) for row in rows[:10]],
        "readiness_global": round(readiness.global_score, 1) if readiness and readiness.answered_count else None,
        "total_opportunities": len(rows),
        "budget_eur": budget,
        "value": totals,
        "by_department": value.by_department(ctx, summaries),
        "open_risks": _open_risks(ctx),
    }


def department(ctx: Context) -> dict:
    """Vue d'un responsable : tout y est borné à ses départements de rattachement."""
    rows = ctx.repo.rows()
    totals = value.portfolio(ctx)
    risks = ctx.repo.risk_counts()
    projects = ctx.repo.list(Project, order_by=(Project.progress.desc(), Project.id))
    active = sum(p.status == ProjectStatus.ACTIVE for p in projects)

    departments = ctx.repo.names(Department)
    names = sorted(
        name for id_, name in departments.items()
        if ctx.scope.is_organization_wide or id_ in ctx.scope.department_ids
    )
    has_finance = ctx.scope.has("finance.read")
    cards = [
        _card("opportunities", "Opportunités", len(rows), ", ".join(names[:3]) or "Aucun département rattaché"),
        _card("active_projects", "Projets actifs", active, f"sur {len(projects)} au total"),
    ]
    if has_finance:
        cards.append(
            _card(
                "annual_benefit", "Gains annuels attendus", totals["annual_benefit_eur"],
                f"pour un coût total de {_amount(totals['tco_eur'])} sur 3 ans", unit="EUR", tone="positive",
            )
        )
    cards.append(
        _card("open_risks", "Risques ouverts", risks["open"], f"dont {risks['critical']} à niveau critique",
              tone="negative" if risks["critical"] else "neutral")
    )
    return {
        "scope": {**ctx.scope.as_dict(), "department_names": names},
        "kpis": cards,
        "phases": _phases(rows),
        "opportunities": [_row(row) for row in rows[:8]],
        "value": totals if has_finance else None,
        "open_risks": _open_risks(ctx),
        "projects": [
            {
                "id": p.id,
                "code": p.code,
                "name": p.name,
                "phase": p.phase,
                "phase_label": Phase.LABELS[p.phase],
                "status": p.status,
                "progress": p.progress,
                "next_gate_label": p.next_gate_label,
                "next_gate_date": p.next_gate_date.isoformat() if p.next_gate_date else None,
            }
            for p in projects[:8]
        ],
        "kpi_progress": [
            k for k in value.kpis(ctx) if k["baseline_value"] is not None and k["opportunity_id"]
        ]
        if has_finance
        else [],
    }
