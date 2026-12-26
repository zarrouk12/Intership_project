"""Point d'entree de l'API Medicacom AOI Transformation."""
from __future__ import annotations

import logging

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DataError, IntegrityError

from app.api.routers import (
    admin,
    auth,
    crossings,
    dashboards,
    diagnostic,
    opportunities,
    organization,
    projects,
    sheets,
    value,
)
from app.core.config import settings
from app.core.errors import AppError

DESCRIPTION = """
Plateforme de pilotage de l'adoption de l'IA pour l'industrie pharmaceutique.

Parcours couvert : diagnostic TOGAF (M2/M5) -> qualification de solution (M4) ->
priorisation (M7) -> fiche projet (M8) -> suivi du cycle de vie (M9) -> valeur et ROI (M10).

Toutes les données métier sont cloisonnées par organisation, puis bornées aux départements
de l'utilisateur. Le navigateur s'authentifie par un cookie httpOnly ; les clients d'API,
par un jeton obtenu sur `/auth/token`.
"""

app = FastAPI(
    title=settings.PROJECT_NAME,
    description=DESCRIPTION,
    version="1.0.0",
    docs_url="/docs" if settings.is_development else None,
    redoc_url=None,
    openapi_url=f"{settings.API_V1_PREFIX}/openapi.json" if settings.is_development else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With"],
)

logger = logging.getLogger("medicacom")


@app.exception_handler(AppError)
def _app_error(_: Request, error: AppError) -> JSONResponse:
    return JSONResponse({"detail": error.detail}, status_code=error.status_code, headers=error.headers)


@app.exception_handler(IntegrityError)
def _integrity_error(request: Request, error: IntegrityError) -> JSONResponse:
    """La base refuse la donnée : c'est un conflit, dont le détail reste dans les journaux."""
    logger.warning("Contrainte violée sur %s : %s", request.url.path, error.orig)
    return JSONResponse({"detail": "Cette donnée en contredit une autre déjà enregistrée."}, status_code=409)


@app.exception_handler(DataError)
def _data_error(request: Request, error: DataError) -> JSONResponse:
    logger.warning("Valeur refusée sur %s : %s", request.url.path, error.orig)
    return JSONResponse({"detail": "Une valeur est trop longue ou hors limites."}, status_code=422)


@app.middleware("http")
async def _security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "same-origin")
    response.headers.setdefault("X-Frame-Options", "DENY")
    if request.url.path.startswith(settings.API_V1_PREFIX):
        response.headers.setdefault("Cache-Control", "no-store")
    return response

api = APIRouter(prefix=settings.API_V1_PREFIX)
api.include_router(auth.router)
api.include_router(organization.router)
api.include_router(diagnostic.router)
api.include_router(opportunities.router)
api.include_router(crossings.router)
api.include_router(projects.router)
api.include_router(sheets.router)
api.include_router(value.router)
api.include_router(dashboards.router)
api.include_router(admin.router)

app.include_router(api)


@app.get("/health", tags=["Systeme"], summary="Sonde de sante")
def health() -> dict:
    return {"status": "ok", "service": settings.PROJECT_NAME, "version": "1.0.0"}


@app.get("/", tags=["Systeme"], summary="Racine")
def root() -> dict:
    return {
        "name": settings.PROJECT_NAME,
        "docs": "/docs",
        "api": settings.API_V1_PREFIX,
    }
