"""Schemas M8 / M12 : documents, versions, validations, notifications, audit."""
from __future__ import annotations

from datetime import date, datetime
from typing import Any

from pydantic import Field

from app.schemas.common import Decision, ORMModel, StrictModel


class VersionOut(ORMModel):
    id: int
    document_id: int
    number: int
    label: str | None = None
    content: dict[str, Any]
    change_summary: str | None = None
    created_by: str | None = None
    created_at: datetime


class ApprovalCreate(StrictModel):
    """Le décideur et la date viennent du serveur, jamais du corps de la requête."""

    decision: Decision
    comment: str | None = Field(default=None, max_length=4000)
    committee: str | None = Field(default=None, max_length=160)


class ApprovalOut(ORMModel):
    id: int
    organization_id: int
    document_id: int | None = None
    opportunity_id: int | None = None
    project_id: int | None = None
    version_number: int | None = None
    stage_code: str | None = None
    committee: str | None = None
    approver_name: str | None = None
    decision: str
    decided_on: date | None = None
    comment: str | None = None


class DocumentOut(ORMModel):
    id: int
    organization_id: int
    opportunity_id: int | None = None
    project_id: int | None = None
    code: str
    title: str
    doc_type: str
    status: str
    current_version: int
    author: str | None = None
    submitted_at: datetime | None = None


class DocumentDetail(DocumentOut):
    versions: list[VersionOut] = []
    approvals: list[ApprovalOut] = []


class SheetVersionRequest(StrictModel):
    change_summary: str | None = Field(default=None, max_length=4000)
    label: str | None = Field(default=None, max_length=120)


class NotificationOut(ORMModel):
    id: int
    title: str
    body: str | None = None
    level: str
    entity_type: str | None = None
    entity_id: int | None = None
    is_read: bool
    created_at: datetime


class AuditLogOut(ORMModel):
    id: int
    organization_id: int | None = None
    user_id: int | None = None
    user_email: str | None = None
    action: str
    entity_type: str
    entity_id: int | None = None
    entity_label: str | None = None
    old_value: dict[str, Any] | None = None
    new_value: dict[str, Any] | None = None
    ip_address: str | None = None
    created_at: datetime
