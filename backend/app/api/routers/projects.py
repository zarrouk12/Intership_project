"""M9 - Suivi du cycle de vie : projets, gates, jalons, tâches, risques, incidents."""
from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import Ctx, allow
from app.models.project import Issue, Milestone, Mitigation, Project, Risk, Stage, Task
from app.schemas.project import (
    GateRequest,
    IssueCreate,
    IssueOut,
    IssueUpdate,
    MilestoneCreate,
    MilestoneOut,
    MilestoneUpdate,
    MitigationCreate,
    MitigationOut,
    ProjectCreate,
    ProjectDetail,
    ProjectListItem,
    ProjectOut,
    ProjectUpdate,
    RiskCreate,
    RiskOut,
    RiskUpdate,
    StageCreate,
    StageOut,
    TaskCreate,
    TaskOut,
    TaskUpdate,
)
from app.services import projects

router = APIRouter(prefix="/projects", tags=["M9 - Suivi du cycle de vie"])

READ, MANAGE = allow("project.read"), allow("project.manage")


@router.get("", response_model=list[ProjectListItem], dependencies=READ, summary="Lister les projets")
def list_projects(ctx: Ctx, phase: str | None = None, status: str | None = None) -> list[Project]:
    return projects.search(ctx, phase, status)


@router.post("", response_model=ProjectDetail, status_code=201, dependencies=MANAGE,
             summary="Créer un projet et ses phases")
def create_project(payload: ProjectCreate, ctx: Ctx) -> dict:
    return projects.create(ctx, payload.model_dump())


@router.get("/{project_id}", response_model=ProjectDetail, dependencies=READ, summary="Détail d'un projet")
def read_project(project_id: int, ctx: Ctx) -> dict:
    return projects.detail(ctx, project_id)


@router.patch("/{project_id}", response_model=ProjectOut, dependencies=MANAGE, summary="Modifier un projet")
def update_project(project_id: int, payload: ProjectUpdate, ctx: Ctx) -> Project:
    return projects.update(ctx, project_id, payload.model_dump(exclude_unset=True))


@router.post("/{project_id}/gate", response_model=ProjectDetail, dependencies=allow("project.validate_gate"),
             summary="Rendre la décision de gate de la phase en cours")
def pass_gate(project_id: int, payload: GateRequest, ctx: Ctx) -> dict:
    return projects.pass_gate(ctx, project_id, **payload.model_dump())


# ------------------------------------------------------------------- phases, jalons, tâches
@router.post("/stages", response_model=StageOut, status_code=201, dependencies=MANAGE, summary="Ajouter une phase")
def create_stage(payload: StageCreate, ctx: Ctx) -> Stage:
    return projects.add_child(ctx, Stage, payload.model_dump())


@router.get("/{project_id}/milestones", response_model=list[MilestoneOut], dependencies=READ, summary="Jalons")
def list_milestones(project_id: int, ctx: Ctx) -> list[Milestone]:
    return projects.children(ctx, Milestone, project_id)


@router.post("/milestones", response_model=MilestoneOut, status_code=201, dependencies=MANAGE,
             summary="Créer un jalon")
def create_milestone(payload: MilestoneCreate, ctx: Ctx) -> Milestone:
    return projects.add_child(ctx, Milestone, payload.model_dump())


@router.patch("/milestones/{milestone_id}", response_model=MilestoneOut, dependencies=MANAGE,
              summary="Modifier un jalon")
def update_milestone(milestone_id: int, payload: MilestoneUpdate, ctx: Ctx) -> Milestone:
    return projects.update_child(ctx, Milestone, milestone_id, payload.model_dump(exclude_unset=True))


@router.get("/{project_id}/tasks", response_model=list[TaskOut], dependencies=READ, summary="Tâches")
def list_tasks(project_id: int, ctx: Ctx) -> list[Task]:
    return projects.children(ctx, Task, project_id)


@router.post("/tasks", response_model=TaskOut, status_code=201, dependencies=MANAGE, summary="Créer une tâche")
def create_task(payload: TaskCreate, ctx: Ctx) -> Task:
    return projects.add_child(ctx, Task, payload.model_dump())


@router.patch("/tasks/{task_id}", response_model=TaskOut, dependencies=MANAGE, summary="Modifier une tâche")
def update_task(task_id: int, payload: TaskUpdate, ctx: Ctx) -> Task:
    return projects.update_child(ctx, Task, task_id, payload.model_dump(exclude_unset=True))


@router.get("/{project_id}/issues", response_model=list[IssueOut], dependencies=READ, summary="Incidents")
def list_issues(project_id: int, ctx: Ctx) -> list[Issue]:
    return projects.children(ctx, Issue, project_id)


@router.post("/issues", response_model=IssueOut, status_code=201, dependencies=MANAGE,
             summary="Déclarer un incident")
def create_issue(payload: IssueCreate, ctx: Ctx) -> Issue:
    return projects.add_child(ctx, Issue, payload.model_dump())


@router.patch("/issues/{issue_id}", response_model=IssueOut, dependencies=MANAGE, summary="Modifier un incident")
def update_issue(issue_id: int, payload: IssueUpdate, ctx: Ctx) -> Issue:
    return projects.update_child(ctx, Issue, issue_id, payload.model_dump(exclude_unset=True))


# ------------------------------------------------------------------------------- risques
@router.get("/risks/all", response_model=list[RiskOut], dependencies=READ, summary="Risques du périmètre")
def list_risks(
    ctx: Ctx, project_id: int | None = None, opportunity_id: int | None = None, min_score: int | None = None
) -> list[Risk]:
    return projects.list_risks(ctx, project_id, opportunity_id, min_score)


@router.post("/risks", response_model=RiskOut, status_code=201, dependencies=MANAGE, summary="Déclarer un risque")
def create_risk(payload: RiskCreate, ctx: Ctx) -> Risk:
    return projects.create_risk(ctx, payload.model_dump())


@router.patch("/risks/{risk_id}", response_model=RiskOut, dependencies=MANAGE, summary="Modifier un risque")
def update_risk(risk_id: int, payload: RiskUpdate, ctx: Ctx) -> Risk:
    return projects.update_risk(ctx, risk_id, payload.model_dump(exclude_unset=True))


@router.post("/mitigations", response_model=MitigationOut, status_code=201, dependencies=MANAGE,
             summary="Ajouter une mesure de réduction")
def create_mitigation(payload: MitigationCreate, ctx: Ctx) -> Mitigation:
    return projects.add_mitigation(ctx, payload.model_dump())
