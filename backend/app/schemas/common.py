"""Briques communes aux schemas Pydantic v2."""
from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.domain.vocabulary import (
    ApprovalDecision,
    DependencyKind,
    Phase,
    ProjectStatus,
    ReadinessAxis,
)

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=240)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=180)]
Code = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Amount = Annotated[float, Field(ge=0, le=1e12, allow_inf_nan=False)]

PhaseCode = Literal[tuple(Phase.ALL)]
ProjectStatusCode = Literal[tuple(ProjectStatus.ALL)]
Decision = Literal[ApprovalDecision.GO, ApprovalDecision.NO_GO, ApprovalDecision.REVISION]
Axis = Literal[tuple(ReadinessAxis.ALL)]
Kind = Literal[tuple(DependencyKind.ALL)]
Progress = Literal["a_faire", "en_cours", "termine"]


class StrictModel(BaseModel):
    """Corps de requête : un champ inconnu est refusé, jamais ignoré en silence."""

    model_config = ConfigDict(extra="forbid")


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Message(BaseModel):
    detail: str
