"""M9 - Cycle de vie des projets : création, gates et suivi."""
from __future__ import annotations

from datetime import date
from typing import Any

from app.core.errors import Conflict, Invalid, NotFound
from app.domain import workflow
from app.domain.vocabulary import ApprovalDecision, OpportunityStatus, Phase, ProjectStatus, RiskLevel
from app.models.governance import Approval
from app.models.opportunity import Opportunity
from app.models.organization import Department
from app.models.project import Issue, Milestone, Mitigation, Project, Risk, Stage, Task
from app.repositories.portfolio import next_code
from app.services.audit import snapshot
from app.services.context import Context

DEFAULT_STAGES = [
    (Phase.QUALIFICATION, "Qualification", ["Besoin formalisé", "Type de solution qualifié"]),
    (Phase.FRAMING, "Cadrage / Business case", ["Business case validé", "Sponsor engagé"]),
    (Phase.POC, "POC", ["Faisabilité démontrée", "KPI de départ mesuré"]),
    (Phase.PILOT, "Pilote", ["Pilote en conditions réelles", "Adoption mesurée"]),
    (Phase.PRODUCTION, "Mise en production", ["Exploitation transférée", "Valeur captée suivie"]),
]


# ------------------------------------------------------------------------------ projets
def search(ctx: Context, phase: str | None, status: str | None) -> list[Project]:
    filters = [c == v for c, v in ((Project.phase, phase), (Project.status, status)) if v]
    return ctx.repo.list(Project, *filters, order_by=Project.code)


def detail(ctx: Context, project_id: int) -> dict:
    return _detail(ctx, ctx.repo.get(Project, project_id))


def _detail(ctx: Context, project: Project) -> dict:
    data = {column.key: getattr(project, column.key) for column in project.__table__.columns}
    data["stages"] = project.stages
    data["risks"] = sorted(project.risks, key=lambda r: -r.score)
    data["approvals"] = ctx.repo.list(
        Approval, Approval.project_id == project.id, Approval.stage_code.is_not(None), order_by=Approval.id
    )
    return data


def open_project(ctx: Context, data: dict[str, Any]) -> Project:
    """Crée le projet et ses cinq phases ; celles qui précèdent la phase d'entrée sont faites."""
    code = next_code(ctx.db, ctx.organization_id, Project, "PRJ", date.today().year)
    project = ctx.create(Project, {"code": code, **data})
    entry = Phase.ALL.index(project.phase)
    for index, (stage_code, name, criteria) in enumerate(DEFAULT_STAGES):
        done = index < entry
        project.stages.append(
            Stage(
                organization_id=ctx.organization_id,
                code=stage_code,
                name=name,
                sequence=index,
                gate_criteria=criteria,
                gate_passed=done,
                status="termine" if done else "en_cours" if index == entry else "a_faire",
                start_date=date.today() if index == entry else None,
            )
        )
    ctx.db.flush()
    return project


def create(ctx: Context, data: dict[str, Any]) -> dict:
    if data.get("department_id") is not None:
        ctx.repo.get(Department, data["department_id"])
    if data.get("opportunity_id") is not None:
        opportunity = ctx.repo.get_for_write(Opportunity, data["opportunity_id"])
        if opportunity.status not in (OpportunityStatus.APPROVED, OpportunityStatus.IN_POC):
            raise Conflict("Le comité n'a pas encore approuvé cette opportunité.")
        if ctx.repo.first_in_tenant(Project, Project.opportunity_id == opportunity.id):
            raise Conflict("Cette opportunité porte déjà un projet.")
        data["department_id"] = opportunity.department_id
    ctx.scope.assert_covers(data.get("department_id"), "un projet de ce département")
    return _detail(ctx, open_project(ctx, data))


def update(ctx: Context, project_id: int, changes: dict[str, Any]) -> Project:
    project = ctx.repo.get_for_write(Project, project_id)
    if "status" in changes and project.status in ProjectStatus.CLOSED:
        raise Conflict("Le projet est clos : son statut ne change plus.")
    return ctx.update(project, changes)


# -------------------------------------------------------------------------------- gates
def pass_gate(
    ctx: Context, project_id: int, stage_code: str, decision: str, comment: str | None, committee: str | None
) -> dict:
    project = ctx.repo.get_for_write(Project, project_id)
    stage = next((s for s in project.stages if s.code == stage_code), None)
    if stage is None:
        raise NotFound("Phase introuvable sur ce projet")
    workflow.ensure_gate_open(project.status, project.phase, stage.code, stage.name)
    workflow.ensure_justified(decision, comment)

    today = date.today()
    before = snapshot(project)
    if decision == ApprovalDecision.GO:
        stage.gate_passed, stage.status, stage.end_date = True, "termine", today
        upcoming = workflow.next_phase(project.phase)
        if upcoming is None:
            project.status, project.progress = ProjectStatus.DONE, 100.0
        else:
            project.phase = upcoming
            # Une saisie plus avancée du chef de projet n'est jamais ramenée en arrière.
            passed = sum(1 for s in project.stages if s.gate_passed)
            project.progress = max(project.progress or 0, round(100 * passed / len(project.stages)))
            following = next((s for s in project.stages if s.code == upcoming), None)
            if following:
                following.status, following.start_date = "en_cours", today
        project.next_gate_date = project.next_gate_label = None
    elif decision == ApprovalDecision.NO_GO:
        stage.status = project.status = ProjectStatus.STOPPED

    ctx.create(
        Approval,
        {
            "project_id": project.id,
            "opportunity_id": project.opportunity_id,
            "stage_code": stage.code,
            "committee": committee or "Comité IA",
            "approver_name": ctx.user.full_name,
            "approver_user_id": ctx.user.id,
            "decision": decision,
            "decided_on": today,
            "comment": comment,
        },
        audit=False,
    )
    sync_opportunity(ctx, project)
    ctx.db.flush()
    ctx.log_changes(project, before)
    ctx.log("gate", stage, new_value={"decision": decision, "comment": comment, "project": project.code})
    return _detail(ctx, project)


def sync_opportunity(ctx: Context, project: Project) -> None:
    """Le portefeuille lit l'opportunité : elle suit la phase et le sort de son projet."""
    opportunity = project.opportunity
    if opportunity is None:
        return
    before = snapshot(opportunity)
    opportunity.phase = project.phase
    opportunity.status = (
        OpportunityStatus.REJECTED
        if project.status == ProjectStatus.STOPPED
        else workflow.opportunity_status_in_phase(project.phase)
    )
    ctx.db.flush()
    ctx.log_changes(opportunity, before)


# -------------------------------------------------------- phases, jalons, tâches, incidents
ORDER = {Milestone: Milestone.due_date, Task: Task.due_date, Issue: Issue.opened_on.desc()}


def children(ctx: Context, model, project_id: int) -> list:
    ctx.repo.get(Project, project_id)
    return ctx.repo.list(model, model.project_id == project_id, order_by=(ORDER[model], model.id))


def add_child(ctx: Context, model, data: dict[str, Any]):
    project = ctx.repo.get_for_write(Project, data["project_id"])
    stage_id = data.get("stage_id")
    if stage_id is not None and stage_id not in {s.id for s in project.stages}:
        raise NotFound("Phase introuvable sur ce projet")
    if model is Stage and data["code"] in {s.code for s in project.stages}:
        raise Conflict("Ce projet comporte déjà cette phase.")
    return ctx.create(model, data)


def update_child(ctx: Context, model, object_id: int, changes: dict[str, Any]):
    instance = ctx.repo.get_for_write(model, object_id)
    if model is Milestone and changes.get("status") == "termine" and not instance.achieved_on:
        changes.setdefault("achieved_on", date.today())
    if model is Issue and changes.get("status") == "resolu" and not instance.closed_on:
        changes.setdefault("closed_on", date.today())
    return ctx.update(instance, changes)


# ------------------------------------------------------------------------------- risques
def list_risks(
    ctx: Context, project_id: int | None, opportunity_id: int | None, min_score: int | None
) -> list[Risk]:
    filters = [
        c == v for c, v in ((Risk.project_id, project_id), (Risk.opportunity_id, opportunity_id)) if v
    ]
    if min_score:
        filters.append(Risk.probability * Risk.impact >= min_score)
    return ctx.repo.list(Risk, *filters, order_by=((Risk.probability * Risk.impact).desc(), Risk.id))


def check_parents(ctx: Context, data: dict[str, Any]) -> None:
    """Un coût, un gain ou un risque se rattache à un dossier du périmètre d'écriture.

    Sans rattachement, il engage toute l'organisation : seul un périmètre d'organisation
    peut alors le saisir.
    """
    project_id, opportunity_id = data.get("project_id"), data.get("opportunity_id")
    project = ctx.repo.get_for_write(Project, project_id) if project_id is not None else None
    if opportunity_id is not None:
        ctx.repo.get_for_write(Opportunity, opportunity_id)
        if project and project.opportunity_id not in (None, opportunity_id):
            raise Invalid("Ce projet ne porte pas cette opportunité.")
    elif project and "opportunity_id" in data:
        data["opportunity_id"] = project.opportunity_id
    if project is None and opportunity_id is None:
        ctx.scope.assert_covers(None, "une donnée commune à l'organisation")


def create_risk(ctx: Context, data: dict[str, Any]) -> Risk:
    check_parents(ctx, data)
    severity = RiskLevel.from_score(data["probability"] * data["impact"])
    return ctx.create(Risk, {**data, "severity": severity})


def update_risk(ctx: Context, risk_id: int, changes: dict[str, Any]) -> Risk:
    risk = ctx.repo.get_for_write(Risk, risk_id)
    probability = changes.get("probability") or risk.probability
    impact = changes.get("impact") or risk.impact
    return ctx.update(risk, {**changes, "severity": RiskLevel.from_score(probability * impact)})


def add_mitigation(ctx: Context, data: dict[str, Any]) -> Mitigation:
    ctx.repo.get_for_write(Risk, data["risk_id"])
    return ctx.create(Mitigation, data)
