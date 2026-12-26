"""Schemas M8 / M9 : projets, phases, jalons, taches, risques, incidents."""
from __future__ import annotations

from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.domain.vocabulary import Phase, ProjectStatus
from app.schemas.common import (
    Amount,
    Decision,
    ORMModel,
    PhaseCode,
    Progress,
    StrictModel,
    Title,
)
from app.schemas.governance import ApprovalOut

RiskStatus = Literal["ouvert", "en_attente", "maitrise", "clos"]
IssueStatus = Literal["ouvert", "en_cours", "resolu"]
Severity = Literal["faible", "moyenne", "elevee", "critique"]


class MitigationBase(BaseModel):
    action: str
    owner: str | None = None
    due_date: date | None = None
    status: str = "planifie"
    residual_probability: int | None = Field(default=None, ge=1, le=5)
    residual_impact: int | None = Field(default=None, ge=1, le=5)


class MitigationCreate(MitigationBase, StrictModel):
    action: Title
    status: Literal["planifie", "en_cours", "termine"] = "planifie"
    risk_id: int


class MitigationOut(ORMModel, MitigationBase):
    id: int
    risk_id: int


class RiskBase(BaseModel):
    title: str
    category: str | None = None
    probability: int = Field(default=1, ge=1, le=5)
    impact: int = Field(default=1, ge=1, le=5)
    status: str = "ouvert"
    owner: str | None = None
    description: str | None = None
    project_id: int | None = None
    opportunity_id: int | None = None


class RiskCreate(RiskBase, StrictModel):
    title: Title
    status: RiskStatus = "ouvert"


class RiskUpdate(StrictModel):
    title: Title | None = None
    category: str | None = None
    probability: int | None = Field(default=None, ge=1, le=5)
    impact: int | None = Field(default=None, ge=1, le=5)
    status: RiskStatus | None = None
    owner: str | None = None
    description: str | None = None


class RiskOut(ORMModel, RiskBase):
    id: int
    organization_id: int
    severity: str
    score: int
    mitigations: list[MitigationOut] = []


class MilestoneBase(BaseModel):
    name: str
    due_date: date | None = None
    achieved_on: date | None = None
    status: str = "a_faire"
    is_gate: bool = False
    stage_id: int | None = None


class MilestoneCreate(MilestoneBase, StrictModel):
    name: Title
    status: Progress = "a_faire"
    project_id: int


class MilestoneUpdate(StrictModel):
    name: Title | None = None
    due_date: date | None = None
    achieved_on: date | None = None
    status: Progress | None = None


class MilestoneOut(ORMModel, MilestoneBase):
    id: int
    project_id: int


class StageBase(BaseModel):
    code: str
    name: str
    sequence: int = 0
    status: str = "a_faire"
    gate_passed: bool = False
    gate_criteria: list[str] | None = None
    start_date: date | None = None
    end_date: date | None = None


class StageCreate(StrictModel):
    """Une phase naît toujours ouverte : seule une gate peut la franchir."""

    project_id: int
    code: PhaseCode
    name: Title
    sequence: int = Field(default=0, ge=0, le=100)
    gate_criteria: list[str] | None = None
    start_date: date | None = None
    end_date: date | None = None


class StageOut(ORMModel, StageBase):
    id: int
    project_id: int


class TaskBase(BaseModel):
    title: str
    assignee: str | None = None
    status: str = "a_faire"
    due_date: date | None = None
    effort_days: float | None = None
    description: str | None = None
    stage_id: int | None = None


class TaskCreate(TaskBase, StrictModel):
    title: Title
    status: Progress = "a_faire"
    project_id: int


class TaskUpdate(StrictModel):
    title: Title | None = None
    assignee: str | None = None
    status: Progress | None = None
    due_date: date | None = None
    effort_days: float | None = Field(default=None, ge=0)
    description: str | None = None


class TaskOut(ORMModel, TaskBase):
    id: int
    project_id: int


class IssueBase(BaseModel):
    title: str
    severity: str = "moyenne"
    status: str = "ouvert"
    owner: str | None = None
    opened_on: date | None = None
    closed_on: date | None = None
    description: str | None = None
    context: dict[str, Any] | None = None


class IssueCreate(IssueBase, StrictModel):
    title: Title
    severity: Severity = "moyenne"
    status: IssueStatus = "ouvert"
    project_id: int


class IssueUpdate(StrictModel):
    title: Title | None = None
    severity: Severity | None = None
    status: IssueStatus | None = None
    owner: str | None = None
    closed_on: date | None = None
    description: str | None = None


class IssueOut(ORMModel, IssueBase):
    id: int
    project_id: int


class ProjectBase(BaseModel):
    name: str
    opportunity_id: int | None = None
    department_id: int | None = None
    phase: str = "cadrage"
    status: str = "actif"
    sponsor: str | None = None
    business_owner: str | None = None
    technical_owner: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    next_gate_date: date | None = None
    next_gate_label: str | None = None
    budget_eur: float = 0.0
    committed_eur: float = 0.0
    progress: float = Field(default=0.0, ge=0, le=100)
    summary: str | None = None


class ProjectCreate(StrictModel):
    """Un projet entre en qualification ou en cadrage ; la suite passe par les gates."""

    name: Title
    opportunity_id: int | None = None
    department_id: int | None = None
    phase: Literal[Phase.QUALIFICATION, Phase.FRAMING] = Phase.FRAMING
    sponsor: str | None = None
    business_owner: str | None = None
    technical_owner: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    next_gate_date: date | None = None
    next_gate_label: str | None = None
    budget_eur: Amount = 0.0
    committed_eur: Amount = 0.0
    progress: float = Field(default=0.0, ge=0, le=100)
    summary: str | None = None


class ProjectUpdate(StrictModel):
    """La phase avance par les gates, la clôture aussi : seule la suspension se saisit."""

    name: Title | None = None
    status: Literal[ProjectStatus.ACTIVE, ProjectStatus.SUSPENDED] | None = None
    sponsor: str | None = None
    business_owner: str | None = None
    technical_owner: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    next_gate_date: date | None = None
    next_gate_label: str | None = None
    budget_eur: Amount | None = None
    committed_eur: Amount | None = None
    progress: float | None = Field(default=None, ge=0, le=100)
    summary: str | None = None


class ProjectOut(ORMModel, ProjectBase):
    id: int
    organization_id: int
    code: str


class ProjectListItem(ProjectOut):
    """Les phases accompagnent la liste : c'est elles qui dessinent le calendrier."""

    stages: list[StageOut] = []


class ProjectDetail(ProjectOut):
    stages: list[StageOut] = []
    risks: list[RiskOut] = []
    approvals: list[ApprovalOut] = []


class GateRequest(StrictModel):
    stage_code: str
    decision: Decision
    comment: str | None = None
    committee: str | None = None
