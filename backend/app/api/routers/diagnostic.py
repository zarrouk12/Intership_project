"""M2 / M5 - Diagnostic AS-IS et calcul de readiness."""
from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import Ctx, allow
from app.models.diagnostic import Assessment, AssessmentResponse
from app.schemas.diagnostic import (
    AssessmentCreate,
    AssessmentDetail,
    AssessmentOut,
    AssessmentResponseCreate,
    AssessmentResponseOut,
    AssessmentResponseUpdate,
    AssessmentUpdate,
    ReadinessOut,
)
from app.services import diagnostic

router = APIRouter(prefix="/diagnostic", tags=["M2/M5 - Diagnostic & Readiness"])

READ, ANSWER = allow("diagnostic.read"), allow("diagnostic.answer")


@router.get("/assessments", response_model=list[AssessmentOut], dependencies=READ, summary="Lister les campagnes")
def list_assessments(ctx: Ctx, site_id: int | None = None) -> list[Assessment]:
    return diagnostic.list_assessments(ctx, site_id)


@router.post("/assessments", response_model=AssessmentDetail, status_code=201, dependencies=ANSWER,
             summary="Créer une campagne")
def create_assessment(payload: AssessmentCreate, ctx: Ctx) -> Assessment:
    return diagnostic.create_assessment(ctx, payload.model_dump())


@router.get("/assessments/{assessment_id}", response_model=AssessmentDetail, dependencies=READ,
            summary="Détail d'une campagne")
def read_assessment(assessment_id: int, ctx: Ctx) -> Assessment:
    return ctx.repo.get(Assessment, assessment_id)


@router.patch("/assessments/{assessment_id}", response_model=AssessmentOut, dependencies=ANSWER,
              summary="Modifier une campagne")
def update_assessment(assessment_id: int, payload: AssessmentUpdate, ctx: Ctx) -> Assessment:
    return diagnostic.update_assessment(ctx, assessment_id, payload.model_dump(exclude_unset=True))


@router.post("/assessments/{assessment_id}/responses", response_model=AssessmentResponseOut, status_code=201,
             dependencies=ANSWER, summary="Ajouter une réponse")
def add_response(assessment_id: int, payload: AssessmentResponseCreate, ctx: Ctx) -> AssessmentResponse:
    return diagnostic.add_response(ctx, assessment_id, payload.model_dump())


@router.patch("/responses/{response_id}", response_model=AssessmentResponseOut, dependencies=ANSWER,
              summary="Modifier une réponse (note, poids, confiance, preuve)")
def update_response(response_id: int, payload: AssessmentResponseUpdate, ctx: Ctx) -> AssessmentResponse:
    return diagnostic.update_response(ctx, response_id, payload.model_dump(exclude_unset=True))


@router.get("/assessments/{assessment_id}/readiness", response_model=ReadinessOut, dependencies=READ,
            summary="Readiness d'une campagne et dimensions bloquantes")
def assessment_readiness(assessment_id: int, ctx: Ctx) -> dict:
    return diagnostic.assessment_readiness(ctx, assessment_id)


@router.get("/readiness", response_model=ReadinessOut, dependencies=READ,
            summary="Readiness consolidé de l'organisation ou d'un site")
def global_readiness(ctx: Ctx, site_id: int | None = None, assessment_id: int | None = None) -> dict:
    return diagnostic.global_readiness(ctx, site_id, assessment_id)
