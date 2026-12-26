"""M8 - Fiche projet : contenu, versions, comité et export."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter
from fastapi.responses import HTMLResponse, JSONResponse, Response

from app.api.deps import Ctx, allow
from app.models.governance import Approval, Document
from app.schemas.governance import (
    ApprovalCreate,
    ApprovalOut,
    DocumentDetail,
    DocumentOut,
    SheetVersionRequest,
    VersionOut,
)
from app.services import sheets

router = APIRouter(prefix="/sheets", tags=["M8 - Fiche projet"])

READ, WRITE = allow("sheet.read"), allow("sheet.write")

#: Une fiche exportée n'a besoin que de ses styles. Même si une saisie échappait au
#: gabarit, le navigateur ne chargerait ni n'exécuterait rien.
EXPORT_HEADERS = {
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; "
    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
}


@router.get("", response_model=list[DocumentOut], dependencies=READ, summary="Lister les fiches projet")
def list_sheets(ctx: Ctx, opportunity_id: int | None = None) -> list[Document]:
    return sheets.search(ctx, opportunity_id)


@router.get("/opportunity/{opportunity_id}/preview", dependencies=READ, summary="Fiche courante, sans version")
def preview_sheet(opportunity_id: int, ctx: Ctx) -> dict:
    return sheets.preview(ctx, opportunity_id)


@router.post("/opportunity/{opportunity_id}/generate", response_model=DocumentDetail, status_code=201,
             dependencies=WRITE, summary="Enregistrer une nouvelle version")
def generate_sheet(opportunity_id: int, payload: SheetVersionRequest, ctx: Ctx) -> dict:
    return sheets.generate(ctx, opportunity_id, payload.label, payload.change_summary)


@router.post("/opportunity/{opportunity_id}/submit", response_model=DocumentDetail, status_code=201,
             dependencies=WRITE, summary="Soumettre la fiche au comité")
def submit_sheet(opportunity_id: int, payload: SheetVersionRequest, ctx: Ctx) -> dict:
    return sheets.submit(ctx, opportunity_id, payload.label, payload.change_summary)


@router.get("/opportunity/{opportunity_id}/export", response_class=Response, dependencies=READ,
            summary="Exporter la fiche : page imprimable ou données JSON")
def export_sheet(opportunity_id: int, ctx: Ctx, format: Literal["html", "json"] = "json") -> Response:
    code, content = sheets.export(ctx, opportunity_id)
    if format == "json":
        return JSONResponse(content, headers={"Content-Disposition": f'attachment; filename="{code}.json"'})
    return HTMLResponse(sheets.render_html(content), headers=EXPORT_HEADERS)


@router.get("/{document_id}", response_model=DocumentDetail, dependencies=READ,
            summary="Fiche, versions et décisions")
def read_sheet(document_id: int, ctx: Ctx) -> dict:
    return sheets.read(ctx, document_id)


@router.get("/{document_id}/versions/{number}", response_model=VersionOut, dependencies=READ,
            summary="Lire une version")
def read_version(document_id: int, number: int, ctx: Ctx) -> dict:
    return sheets.read_version(ctx, document_id, number)


@router.post("/{document_id}/approvals", response_model=ApprovalOut, status_code=201,
             dependencies=allow("sheet.approve"), summary="Rendre la décision du comité")
def approve_sheet(document_id: int, payload: ApprovalCreate, ctx: Ctx) -> Approval:
    return sheets.decide(ctx, document_id, payload.decision, payload.comment, payload.committee)
