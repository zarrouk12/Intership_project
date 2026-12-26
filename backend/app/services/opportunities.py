"""M3 / M4 / M7 - Dépôt, qualification et priorisation des opportunités."""
from __future__ import annotations

from datetime import date
from typing import Any

from sqlalchemy import func

from app.core.errors import Conflict
from app.domain import crossing, recommendation, scoring, workflow
from app.domain.questionnaire import questionnaire_for
from app.domain.vocabulary import AIType, DocumentStatus, OpportunityStatus, Phase
from app.models.architecture import Process
from app.models.governance import Document
from app.models.opportunity import AIRecommendation, Dependency, Opportunity
from app.models.organization import Department, Organization, Site
from app.models.project import Project
from app.repositories.portfolio import next_code
from app.services.audit import snapshot
from app.services.context import Context

STATUS_LABELS = {
    OpportunityStatus.DRAFT: "Brouillon",
    OpportunityStatus.EVALUATED: "Évalué",
    OpportunityStatus.BUSINESS_CASE: "Business case",
    OpportunityStatus.ON_HOLD: "En attente du comité",
    OpportunityStatus.APPROVED: "Approuvé",
    OpportunityStatus.IN_POC: "En POC",
    OpportunityStatus.REJECTED: "Rejeté",
}
CRITERIA = tuple(scoring.DEFAULT_WEIGHTS)


# ------------------------------------------------------------------------------ lecture
def _named(ctx: Context, items: list[Opportunity]) -> list[Opportunity]:
    departments, sites = ctx.repo.names(Department), ctx.repo.names(Site)
    for item in items:
        item.department_name = departments.get(item.department_id)
        item.site_name = sites.get(item.site_id)
    return items


def search(
    ctx: Context,
    *,
    department_id: int | None = None,
    site_id: int | None = None,
    ai_type: str | None = None,
    phase: str | None = None,
    status: str | None = None,
    min_score: float | None = None,
    text: str | None = None,
    limit: int = 200,
    offset: int = 0,
) -> list[Opportunity]:
    o = Opportunity
    filters = [
        column == value
        for column, value in (
            (o.department_id, department_id), (o.site_id, site_id), (o.phase, phase), (o.status, status),
        )
        if value
    ]
    if min_score is not None:
        filters.append(o.priority_score >= min_score)
    if text:
        needle = text.lower()
        filters.append(
            func.lower(o.title).contains(needle, autoescape=True)
            | func.lower(o.code).contains(needle, autoescape=True)
        )
    if ai_type:
        filters.append(o.recommendation.has(AIRecommendation.ai_type == ai_type))
    return _named(
        ctx,
        ctx.repo.list(o, *filters, order_by=(o.priority_score.desc(), o.id), limit=limit, offset=offset),
    )


def read(ctx: Context, opportunity_id: int) -> Opportunity:
    return _named(ctx, [ctx.repo.get(Opportunity, opportunity_id)])[0]


def reference(ctx: Context) -> dict:
    return {
        "ai_types": [{"code": c, "label": AIType.LABELS[c]} for c in AIType.ALL],
        "phases": [{"code": c, "label": Phase.LABELS[c]} for c in Phase.ALL],
        "statuses": [{"code": code, "label": label} for code, label in STATUS_LABELS.items()],
        "scoring_weights": scoring.normalize_weights(weights_of(ctx)),
        "default_scoring_weights": scoring.DEFAULT_WEIGHTS,
    }


def questionnaire(ctx: Context, department_id: int | None) -> dict:
    return questionnaire_for(ctx.repo.get(Department, department_id).family if department_id else None)


def weights_of(ctx: Context) -> dict[str, float] | None:
    """Pondérations retenues par l'organisation à sa dernière priorisation."""
    return ctx.db.get(Organization, ctx.organization_id).scoring_weights


# ------------------------------------------------------------------------------ écriture
def _check_references(ctx: Context, data: dict[str, Any]) -> None:
    for field, model in (("department_id", Department), ("site_id", Site), ("process_id", Process)):
        if data.get(field) is not None:
            ctx.repo.get(model, data[field])


def _rescore(opportunity: Opportunity, weights: dict[str, float] | None) -> None:
    breakdown = scoring.score_opportunity(opportunity, weights)
    opportunity.priority_score = breakdown.priority_score
    opportunity.score_explanation = breakdown.as_dict()


def _recommend(ctx: Context, opportunity: Opportunity) -> AIRecommendation:
    result = recommendation.qualify(opportunity)
    fields = (
        "ai_type", "ai_type_label", "solution_pattern", "rationale", "confidence",
        "fired_rules", "alternatives", "guardrails",
    )
    if opportunity.recommendation is None:
        opportunity.recommendation = AIRecommendation(
            organization_id=ctx.organization_id, **{f: result[f] for f in fields}
        )
    else:
        for field in fields:
            setattr(opportunity.recommendation, field, result[field])
    ctx.db.flush()
    return opportunity.recommendation


def refresh_status(ctx: Context, opportunity: Opportunity) -> None:
    opportunity.status = workflow.instruction_status(
        opportunity.status,
        scored=any(getattr(opportunity, c) for c in CRITERIA),
        costed=ctx.repo.is_costed(opportunity.id),
    )


def _process(ctx: Context, opportunity: Opportunity) -> None:
    """Qualification, score et avancement découlent des réponses saisies."""
    _recommend(ctx, opportunity)
    _rescore(opportunity, weights_of(ctx))
    refresh_status(ctx, opportunity)
    ctx.db.flush()


def create(ctx: Context, data: dict[str, Any]) -> Opportunity:
    _check_references(ctx, data)
    ctx.scope.assert_covers(data.get("department_id"), "une opportunité de ce département")
    code = next_code(ctx.db, ctx.organization_id, Opportunity, "OPP", date.today().year)
    opportunity = ctx.create(Opportunity, {"code": code, **data}, audit=False)
    _process(ctx, opportunity)
    ctx.log("create", opportunity, new_value=snapshot(opportunity))
    return _named(ctx, [opportunity])[0]


def update(ctx: Context, opportunity_id: int, changes: dict[str, Any]) -> Opportunity:
    opportunity = ctx.repo.get_for_write(Opportunity, opportunity_id)
    _check_references(ctx, changes)
    if "department_id" in changes:
        ctx.scope.assert_covers(changes["department_id"], "une opportunité de ce département")
    ctx.update(opportunity, changes)
    _process(ctx, opportunity)
    return _named(ctx, [opportunity])[0]


def delete(ctx: Context, opportunity_id: int) -> None:
    opportunity = ctx.repo.get_for_write(Opportunity, opportunity_id)
    engaged = ctx.repo.first(
        Document,
        Document.opportunity_id == opportunity.id,
        Document.status.in_([DocumentStatus.SUBMITTED, DocumentStatus.APPROVED, DocumentStatus.REJECTED]),
    ) or ctx.repo.first(Project, Project.opportunity_id == opportunity.id)
    if engaged:
        raise Conflict(
            "Ce dossier est passé en comité ou porte un projet : il se conserve, il ne se supprime pas."
        )
    ctx.delete(opportunity)


# -------------------------------------------------------------------- M4 : qualification
def requalify(ctx: Context, opportunity_id: int) -> AIRecommendation:
    opportunity = ctx.repo.get_for_write(Opportunity, opportunity_id)
    before = snapshot(opportunity.recommendation)
    result = _recommend(ctx, opportunity)
    ctx.log("qualify", result, label=opportunity.title, old_value=before or None, new_value=snapshot(result))
    return result


def simulate(data: dict[str, Any]) -> dict:
    return recommendation.qualify(Opportunity(**data))


# ---------------------------------------------------------------------- M7 : priorisation
def explain(ctx: Context, opportunity_id: int) -> dict:
    opportunity = ctx.repo.get(Opportunity, opportunity_id)
    return scoring.score_opportunity(opportunity, weights_of(ctx)).as_dict()


def prioritize(
    ctx: Context, weights: dict[str, float] | None, wave_size: int, apply_synergies: bool
) -> dict:
    """Reclasse le portefeuille. Les pondérations retenues servent ensuite à toute saisie :
    sans cela, modifier un dossier le rescorerait sur une autre règle que ses voisins."""
    if not ctx.scope.is_organization_wide:
        ctx.scope.assert_covers(None, "le classement de l'organisation")
    items = ctx.repo.list(Opportunity)
    if apply_synergies:
        synergies = crossing.synergy_scores(items, ctx.repo.list(Dependency))
        for item in items:
            item.synergies = synergies.get(item.id, item.synergies)

    normalized = scoring.normalize_weights(weights)
    ctx.db.get(Organization, ctx.organization_id).scoring_weights = normalized if weights else None
    for item in items:
        _rescore(item, normalized if weights else None)
    ordered = scoring.assign_ranks_and_waves(items, wave_size=wave_size)
    ctx.db.flush()
    ctx.log(
        "prioritize",
        entity_type="opportunity",
        label=f"{len(ordered)} opportunités reclassées",
        new_value={"weights": normalized, "wave_size": wave_size},
    )
    return {
        "weights": normalized,
        "items": [
            {
                "id": o.id,
                "code": o.code,
                "title": o.title,
                "priority_score": round(o.priority_score, 1),
                "priority_rank": o.priority_rank,
                "wave": o.wave,
                "department_name": o.department_name,
                "ai_type_label": o.recommendation.ai_type_label if o.recommendation else None,
                "phase": o.phase,
                "status": o.status,
            }
            for o in _named(ctx, ordered)
        ],
    }
