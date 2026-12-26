"""M12 - Journal d'audit (lecture seule) et notifications personnelles."""
from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Query

from app.api.deps import Ctx, allow
from app.models.governance import AuditLog, Notification
from app.schemas.governance import AuditLogOut, NotificationOut
from app.services import journal, notifications

router = APIRouter(prefix="/admin", tags=["M12 - Administration & audit"])


@router.get("/audit-logs", response_model=list[AuditLogOut], dependencies=allow("audit.read"),
            summary="Consulter le journal d'audit")
def list_audit_logs(
    ctx: Ctx,
    entity_type: str | None = None,
    entity_id: int | None = None,
    action: str | None = None,
    user_id: int | None = None,
    since: datetime | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[AuditLog]:
    return journal.search(
        ctx, entity_type=entity_type, entity_id=entity_id, action=action, user_id=user_id,
        since=since, limit=limit, offset=offset,
    )


@router.get("/audit-logs/{entity_type}/{entity_id}", response_model=list[AuditLogOut],
            dependencies=allow("audit.read"), summary="Historique d'une entité")
def entity_history(entity_type: str, entity_id: int, ctx: Ctx) -> list[AuditLog]:
    return journal.search(ctx, entity_type=entity_type, entity_id=entity_id, limit=500)


@router.get("/notifications", response_model=list[NotificationOut], summary="Mes notifications")
def list_notifications(ctx: Ctx, unread_only: bool = False) -> list[Notification]:
    return notifications.mine(ctx, unread_only)


@router.post("/notifications/read", response_model=list[NotificationOut], summary="Tout marquer comme lu")
def mark_all_read(ctx: Ctx) -> list[Notification]:
    return notifications.mark_all_read(ctx)


@router.post("/notifications/{notification_id}/read", response_model=NotificationOut,
             summary="Marquer une de mes notifications comme lue")
def mark_read(notification_id: int, ctx: Ctx) -> Notification:
    return notifications.mark_read(ctx, notification_id)
