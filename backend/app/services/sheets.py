"""M8 - Fiche projet : contenu, versions, soumission et décision du comité."""
from __future__ import annotations

from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

from jinja2 import Environment, FileSystemLoader

from app.core.errors import NotFound
from app.domain import scoring, workflow
from app.domain.value import compute_value, kpi_progress
from app.domain.vocabulary import ApprovalDecision, DocumentStatus, OpportunityStatus, Phase
from app.models.architecture import KPI
from app.models.governance import Approval, Document, Version
from app.models.opportunity import Opportunity
from app.models.project import Project, Risk
from app.models.value import Benefit, Cost
from app.services import projects
from app.services.audit import snapshot
from app.services.context import Context
from app.services.notifications import notify
from app.services.opportunities import weights_of

SHEET = "fiche_projet"
FINANCE = "finance.read"

templates = Environment(
    loader=FileSystemLoader(Path(__file__).resolve().parent.parent / "templates"),
    autoescape=True,
    trim_blocks=True,
    lstrip_blocks=True,
)
templates.filters["euros"] = lambda v: f"{v:,.0f} €".replace(",", "\u202f")
templates.filters["fr"] = lambda v: f"{v:g}".replace(".", ",") if isinstance(v, (int, float)) else v


# ------------------------------------------------------------------------------ contenu
def build(ctx: Context, opportunity: Opportunity) -> dict[str, Any]:
    """Assemble la fiche complète à partir des données vivantes."""

    def linked(model, **kwargs) -> list:
        return ctx.repo.list(model, model.opportunity_id == opportunity.id, **kwargs)

    costs, benefits = linked(Cost, order_by=Cost.id), linked(Benefit, order_by=Benefit.id)
    risks = sorted(linked(Risk), key=lambda r: (-r.score, r.id))
    project = ctx.repo.first(Project, Project.opportunity_id == opportunity.id)
    reco = opportunity.recommendation
    breakdown = scoring.score_opportunity(opportunity, weights_of(ctx))

    return {
        "code": opportunity.code,
        "title": opportunity.title,
        "generated_on": date.today().isoformat(),
        "identity": {
            "department_id": opportunity.department_id,
            "sponsor": opportunity.sponsor,
            "business_owner": opportunity.business_owner,
            "technical_owner": opportunity.technical_owner,
            "phase": opportunity.phase,
            "phase_label": Phase.LABELS[opportunity.phase],
            "status": opportunity.status,
        },
        "as_is": {
            "context": opportunity.as_is_context,
            "pain_points": opportunity.pain_points,
            "desired_outcome": opportunity.desired_outcome,
        },
        "recommendation": {
            "ai_type": reco.ai_type if reco else None,
            "ai_type_label": reco.ai_type_label if reco else None,
            "solution_pattern": reco.solution_pattern if reco else None,
            "rationale": reco.rationale if reco else None,
            "confidence": reco.confidence if reco else None,
            "alternatives": (reco.alternatives if reco else None) or [],
            "guardrails": (reco.guardrails if reco else None) or [],
            "fired_rules": (reco.fired_rules if reco else None) or [],
        },
        "kpis": [kpi_progress(k) for k in linked(KPI, order_by=KPI.id)],
        "business_case": compute_value(costs, benefits).as_dict(),
        "costs": [{"label": c.label, "amount_eur": c.amount_eur, "recurring": c.recurring} for c in costs],
        "benefits": [
            {"label": b.label, "annual_amount_eur": b.annual_amount_eur, "pnl_line": b.pnl_line}
            for b in benefits
        ],
        "risks": [
            {
                "title": r.title,
                "category": r.category,
                "probability": r.probability,
                "impact": r.impact,
                "score": r.score,
                "severity": r.severity,
                "mitigations": [m.action for m in r.mitigations],
            }
            for r in risks
        ],
        "priority": {
            **breakdown.as_dict(),
            "rank": opportunity.priority_rank,
            "portfolio_size": ctx.repo.size(),
            "portfolio_average": ctx.repo.criteria_average(),
            "wave": opportunity.wave,
        },
        "project": {
            "id": project.id if project else None,
            "code": project.code if project else None,
            "next_gate_label": project.next_gate_label if project else None,
            "next_gate_date": project.next_gate_date.isoformat()
            if project and project.next_gate_date
            else None,
        },
    }


def redact(ctx: Context, content: dict[str, Any]) -> dict[str, Any]:
    """Sans droit financier, le chiffrage disparaît, y compris des versions archivées."""
    if ctx.scope.has(FINANCE):
        return content
    return {**content, "business_case": None, "costs": [], "benefits": []}


def _document(ctx: Context, opportunity_id: int) -> Document | None:
    return ctx.repo.first(
        Document, Document.opportunity_id == opportunity_id, Document.doc_type == SHEET
    )


def _view(ctx: Context, document: Document) -> dict[str, Any]:
    data = {column.key: getattr(document, column.key) for column in document.__table__.columns}
    data["versions"] = [
        {**{c.key: getattr(v, c.key) for c in v.__table__.columns}, "content": redact(ctx, v.content)}
        for v in document.versions
    ]
    data["approvals"] = document.approvals
    return data


# ------------------------------------------------------------------------------ lecture
def search(ctx: Context, opportunity_id: int | None) -> list[Document]:
    filters = [Document.opportunity_id == opportunity_id] if opportunity_id else []
    return ctx.repo.list(Document, *filters, order_by=Document.code)


def preview(ctx: Context, opportunity_id: int) -> dict[str, Any]:
    opportunity = ctx.repo.get(Opportunity, opportunity_id)
    document = _document(ctx, opportunity.id)
    return {
        **redact(ctx, build(ctx, opportunity)),
        "document": {
            "id": document.id,
            "status": document.status,
            "current_version": document.current_version,
        }
        if document
        else None,
    }


def read(ctx: Context, document_id: int) -> dict[str, Any]:
    return _view(ctx, ctx.repo.get(Document, document_id))


def read_version(ctx: Context, document_id: int, number: int) -> dict[str, Any]:
    versions = read(ctx, document_id)["versions"]
    found = next((v for v in versions if v["number"] == number), None)
    if found is None:
        raise NotFound("Version introuvable")
    return found


def export(ctx: Context, opportunity_id: int) -> tuple[str, dict[str, Any]]:
    opportunity = ctx.repo.get(Opportunity, opportunity_id)
    return opportunity.code, redact(ctx, build(ctx, opportunity))


def render_html(content: dict[str, Any]) -> str:
    """Le gabarit échappe toute donnée saisie : une fiche ne peut pas porter de script."""
    return templates.get_template("sheet.html").render(sheet=content)


# --------------------------------------------------------------------- versions, comité
def _new_version(
    ctx: Context, opportunity: Opportunity, document: Document | None, label: str | None, summary: str
) -> Document:
    if document is None:
        document = ctx.create(
            Document,
            {
                "opportunity_id": opportunity.id,
                "code": f"FICHE-{opportunity.code}",
                "title": f"Fiche projet - {opportunity.title}"[:240],
                "doc_type": SHEET,
                "current_version": 0,
                "author": ctx.user.full_name,
            },
            audit=False,
        )
    document.current_version += 1
    document.status = workflow.status_after_new_version(document.status)
    document.versions.append(
        Version(
            organization_id=ctx.organization_id,
            number=document.current_version,
            label=label or f"v{document.current_version}",
            content=build(ctx, opportunity),
            change_summary=summary,
            created_by=ctx.user.full_name,
        )
    )
    ctx.db.flush()
    ctx.log("generate", document, new_value={"version": document.current_version})
    return document


def generate(ctx: Context, opportunity_id: int, label: str | None, summary: str | None) -> dict[str, Any]:
    opportunity = ctx.repo.get_for_write(Opportunity, opportunity_id)
    document = _document(ctx, opportunity.id)
    if document:
        workflow.ensure_editable(document.status)
    summary = summary or "Version établie à partir des données courantes"
    return _view(ctx, _new_version(ctx, opportunity, document, label, summary))


def submit(ctx: Context, opportunity_id: int, label: str | None, summary: str | None) -> dict[str, Any]:
    """Fige une version et la confie au comité : c'est elle, et elle seule, qu'il décide."""
    opportunity = ctx.repo.get_for_write(Opportunity, opportunity_id)
    document = _document(ctx, opportunity.id)
    if document:
        workflow.ensure_submittable(document.status)
    document = _new_version(ctx, opportunity, document, label, summary or "Soumission au comité")
    before, opportunity_before = snapshot(document), snapshot(opportunity)
    document.status = DocumentStatus.SUBMITTED
    document.submitted_by_id = ctx.user.id
    document.submitted_at = datetime.now(UTC)
    document.approvals.append(
        Approval(
            organization_id=ctx.organization_id,
            opportunity_id=opportunity.id,
            version_number=document.current_version,
            committee="Comité IA",
            decision=ApprovalDecision.PENDING,
        )
    )
    opportunity.status = OpportunityStatus.ON_HOLD
    ctx.db.flush()
    ctx.log_changes(document, before)
    ctx.log_changes(opportunity, opportunity_before)
    notify(
        ctx,
        ctx.accounts.approvers(opportunity.department_id),
        title="Fiche à examiner en comité",
        body=f"{ctx.user.full_name} a soumis « {opportunity.title} » ({opportunity.code}).",
        level="warning",
        entity_type="opportunity",
        entity_id=opportunity.id,
    )
    return _view(ctx, document)


DECISION_NOTICE = {
    ApprovalDecision.GO: ("Fiche approuvée par le comité", "success"),
    ApprovalDecision.NO_GO: ("Fiche rejetée par le comité", "danger"),
    ApprovalDecision.REVISION: ("Le comité demande une révision", "warning"),
}


def decide(
    ctx: Context, document_id: int, decision: str, comment: str | None, committee: str | None
) -> Approval:
    document = ctx.repo.get_for_write(Document, document_id)
    workflow.ensure_decidable(document.status)
    workflow.ensure_justified(decision, comment)

    before = snapshot(document)
    approval = next((a for a in document.approvals if a.decision == ApprovalDecision.PENDING), None)
    if approval is None:
        approval = Approval(organization_id=ctx.organization_id, opportunity_id=document.opportunity_id)
        document.approvals.append(approval)
    approval.version_number = document.current_version
    approval.decision = decision
    approval.comment = comment
    approval.committee = committee or approval.committee or "Comité IA"
    approval.approver_name = ctx.user.full_name
    approval.approver_user_id = ctx.user.id
    approval.decided_on = date.today()

    document.status, opportunity_status = workflow.DECISIONS[decision]
    ctx.db.flush()
    ctx.log(
        "approve",
        document,
        old_value={"status": before["status"]},
        new_value={
            "status": document.status, "decision": decision,
            "comment": comment, "version": document.current_version,
        },
    )
    if document.opportunity_id:
        _apply(ctx, ctx.repo.get(Opportunity, document.opportunity_id), decision, opportunity_status)

    title, level = DECISION_NOTICE[decision]
    notify(
        ctx,
        [document.submitted_by_id] if document.submitted_by_id else [],
        title=title,
        body=f"{document.title}." + (f" Motif : {comment}" if comment else ""),
        level=level,
        entity_type="opportunity",
        entity_id=document.opportunity_id,
    )
    return approval


def _apply(ctx: Context, opportunity: Opportunity, decision: str, status: str) -> None:
    """Un accord ouvre le projet s'il n'existe pas encore ; sinon il en suit la phase."""
    before = snapshot(opportunity)
    opportunity.status = status
    if decision == ApprovalDecision.GO:
        project = ctx.repo.first(Project, Project.opportunity_id == opportunity.id)
        if project is None:
            project = projects.open_project(
                ctx,
                {
                    "name": opportunity.title,
                    "opportunity_id": opportunity.id,
                    "department_id": opportunity.department_id,
                    "phase": workflow.phase_after_approval(opportunity.phase),
                    "sponsor": opportunity.sponsor,
                    "business_owner": opportunity.business_owner,
                    "technical_owner": opportunity.technical_owner,
                    "budget_eur": opportunity.estimated_cost_eur,
                    "summary": opportunity.summary,
                    "start_date": date.today(),
                },
            )
        opportunity.phase = project.phase
        opportunity.status = workflow.opportunity_status_in_phase(project.phase)
    ctx.db.flush()
    ctx.log_changes(opportunity, before)
