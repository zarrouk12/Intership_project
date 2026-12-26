"""M12 - Lecture du journal d'audit. Aucune fonction ne le modifie."""
from __future__ import annotations

from datetime import datetime

from app.models.governance import AuditLog
from app.services.context import Context


def search(
    ctx: Context,
    *,
    entity_type: str | None = None,
    entity_id: int | None = None,
    action: str | None = None,
    user_id: int | None = None,
    since: datetime | None = None,
    limit: int | None = None,
    offset: int | None = None,
) -> list[AuditLog]:
    a = AuditLog
    filters = [
        c == v
        for c, v in ((a.entity_type, entity_type), (a.entity_id, entity_id), (a.action, action), (a.user_id, user_id))
        if v
    ]
    if since:
        filters.append(a.created_at >= since)
    return ctx.repo.list(a, *filters, order_by=(a.created_at.desc(), a.id.desc()), limit=limit, offset=offset)
