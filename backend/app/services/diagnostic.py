"""M2 / M5 - Campagnes de diagnostic et readiness.

Le diagnostic décrit l'organisation entière : il se lit et se remplit sans borne de
département.
"""
from __future__ import annotations

from typing import Any

from app.core.errors import NotFound
from app.domain.readiness import (
    ReadinessResult,
    blank_responses,
    compute_for_assessment,
    compute_readiness,
)
from app.models.diagnostic import Assessment, AssessmentResponse
from app.models.organization import Department, Site
from app.services.audit import snapshot
from app.services.context import Context


def list_assessments(ctx: Context, site_id: int | None) -> list[Assessment]:
    filters = [Assessment.site_id == site_id] if site_id else []
    return ctx.repo.list(Assessment, *filters, order_by=(Assessment.created_at.desc(), Assessment.id))


def create_assessment(ctx: Context, data: dict[str, Any]) -> Assessment:
    # Sans réponses fournies, la campagne reçoit le questionnaire standard à remplir.
    responses = data.pop("responses") or blank_responses()
    for field, model in (("site_id", Site), ("department_id", Department)):
        if data.get(field) is not None:
            ctx.repo.get(model, data[field])
    assessment = Assessment(organization_id=ctx.organization_id, **data)
    assessment.responses = [
        AssessmentResponse(organization_id=ctx.organization_id, **response) for response in responses
    ]
    ctx.repo.add(assessment)
    ctx.log("create", assessment, new_value=snapshot(assessment))
    return assessment


def update_assessment(ctx: Context, assessment_id: int, changes: dict[str, Any]) -> Assessment:
    return ctx.update(ctx.repo.get(Assessment, assessment_id), changes)


def add_response(ctx: Context, assessment_id: int, data: dict[str, Any]) -> AssessmentResponse:
    assessment = ctx.repo.get(Assessment, assessment_id)
    return ctx.create(AssessmentResponse, {"assessment_id": assessment.id, **data})


def update_response(ctx: Context, response_id: int, changes: dict[str, Any]) -> AssessmentResponse:
    return ctx.update(ctx.repo.get(AssessmentResponse, response_id), changes)


def assessment_readiness(ctx: Context, assessment_id: int) -> dict:
    return compute_for_assessment(ctx.repo.get(Assessment, assessment_id)).as_dict()


def readiness(
    ctx: Context, site_id: int | None = None, assessment_id: int | None = None
) -> ReadinessResult | None:
    filters = [
        c == v for c, v in ((Assessment.site_id, site_id), (Assessment.id, assessment_id)) if v
    ]
    assessments = ctx.repo.list(Assessment, *filters)
    if not assessments:
        return None
    return compute_readiness(
        [r for a in assessments for r in a.responses],
        blocking_threshold=min(a.blocking_threshold for a in assessments),
    )


def global_readiness(ctx: Context, site_id: int | None, assessment_id: int | None) -> dict:
    result = readiness(ctx, site_id, assessment_id)
    if result is None:
        raise NotFound("Aucune campagne de diagnostic trouvée")
    return result.as_dict()
