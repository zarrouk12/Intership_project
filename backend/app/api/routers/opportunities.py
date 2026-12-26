"""M3 / M4 / M7 - Opportunités, qualification et priorisation."""
from __future__ import annotations

from fastapi import APIRouter, Query

from app.api.deps import Ctx, allow
from app.models.opportunity import AIRecommendation, Opportunity
from app.schemas.opportunity import (
    MatrixPoint,
    OpportunityCreate,
    OpportunityOut,
    OpportunitySimulation,
    OpportunityUpdate,
    PrioritizeRequest,
    PrioritizeResult,
    RecommendationOut,
    ScoreExplanationOut,
)
from app.services import dashboards, opportunities

router = APIRouter(prefix="/opportunities", tags=["M3/M4/M7 - Opportunités"])

READ = allow("opportunity.read")
UPDATE = allow("opportunity.update")


@router.get("", response_model=list[OpportunityOut], dependencies=READ, summary="Lister et filtrer")
def list_opportunities(
    ctx: Ctx,
    department_id: int | None = None,
    site_id: int | None = None,
    ai_type: str | None = None,
    phase: str | None = None,
    status: str | None = None,
    min_score: float | None = Query(default=None, ge=0, le=100),
    search: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=200, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[Opportunity]:
    return opportunities.search(
        ctx, department_id=department_id, site_id=site_id, ai_type=ai_type, phase=phase,
        status=status, min_score=min_score, text=search, limit=limit, offset=offset,
    )


@router.get("/reference", dependencies=READ, summary="Référentiels : types, phases, statuts, pondérations")
def reference(ctx: Ctx) -> dict:
    return opportunities.reference(ctx)


@router.get("/questionnaire", dependencies=READ, summary="M3 - Questionnaire commun et propre au département")
def questionnaire(ctx: Ctx, department_id: int | None = None) -> dict:
    return opportunities.questionnaire(ctx, department_id)


@router.get("/matrix", response_model=list[MatrixPoint], dependencies=allow("portfolio.read"),
            summary="Matrice Impact x Faisabilité")
def matrix(ctx: Ctx) -> list[dict]:
    return dashboards.matrix(ctx)


@router.get("/{opportunity_id}", response_model=OpportunityOut, dependencies=READ, summary="Détail")
def read_opportunity(opportunity_id: int, ctx: Ctx) -> Opportunity:
    return opportunities.read(ctx, opportunity_id)


@router.post("", response_model=OpportunityOut, status_code=201, dependencies=allow("opportunity.create"),
             summary="Créer une opportunité")
def create_opportunity(payload: OpportunityCreate, ctx: Ctx) -> Opportunity:
    return opportunities.create(ctx, payload.model_dump())


@router.patch("/{opportunity_id}", response_model=OpportunityOut, dependencies=UPDATE, summary="Modifier")
def update_opportunity(opportunity_id: int, payload: OpportunityUpdate, ctx: Ctx) -> Opportunity:
    return opportunities.update(ctx, opportunity_id, payload.model_dump(exclude_unset=True))


@router.delete("/{opportunity_id}", status_code=204, dependencies=UPDATE,
               summary="Supprimer un dossier jamais passé en comité")
def delete_opportunity(opportunity_id: int, ctx: Ctx) -> None:
    opportunities.delete(ctx, opportunity_id)


@router.post("/{opportunity_id}/qualify", response_model=RecommendationOut,
             dependencies=allow("recommendation.override"), summary="M4 - Requalifier")
def qualify_opportunity(opportunity_id: int, ctx: Ctx) -> AIRecommendation:
    return opportunities.requalify(ctx, opportunity_id)


@router.post("/qualify/simulate", dependencies=allow("recommendation.read"),
             summary="M4 - Simuler une qualification sans enregistrer")
def simulate_qualification(payload: OpportunitySimulation) -> dict:
    return opportunities.simulate(payload.model_dump())


@router.get("/{opportunity_id}/score", response_model=ScoreExplanationOut, dependencies=READ,
            summary="M7 - Détail explicable du score")
def explain_score(opportunity_id: int, ctx: Ctx) -> dict:
    return opportunities.explain(ctx, opportunity_id)


@router.post("/prioritize", response_model=PrioritizeResult, dependencies=allow("portfolio.prioritize"),
             summary="M7 - Reclasser le portefeuille")
def prioritize(payload: PrioritizeRequest, ctx: Ctx) -> dict:
    weights = payload.weights.model_dump(exclude_none=True) if payload.weights else None
    return opportunities.prioritize(ctx, weights, payload.wave_size, payload.apply_synergies)
