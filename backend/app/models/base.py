"""Mixins communs et enumerations metier (stockees en texte pour rester portables)."""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column

from app.domain.vocabulary import (  # noqa: F401  (réexportés pour les modèles)
    AIType,
    ApprovalDecision,
    DependencyKind,
    DocumentStatus,
    OpportunityStatus,
    Phase,
    ProjectStatus,
    ReadinessAxis,
    RiskLevel,
)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


def one_of(column: str, values: list[str], name: str) -> CheckConstraint:
    """Contrainte de domaine : la base refuse aussi une valeur hors référentiel."""
    allowed = ", ".join(f"'{value}'" for value in values)
    return CheckConstraint(f"{column} IN ({allowed})", name=name)
