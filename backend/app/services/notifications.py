"""Notifications : chacun ne voit et n'acquitte que les siennes."""
from __future__ import annotations

from collections.abc import Iterable

from app.core.errors import NotFound
from app.models.governance import Notification
from app.models.rbac import User
from app.services.context import Context


def notify(
    ctx: Context, users: Iterable[User | int], *, title: str, body: str, level: str = "info",
    entity_type: str | None = None, entity_id: int | None = None,
) -> None:
    ids = {user if isinstance(user, int) else user.id for user in users} - {ctx.user.id}
    for user_id in sorted(ids):
        ctx.create(
            Notification,
            {
                "user_id": user_id, "title": title[:240], "body": body, "level": level,
                "entity_type": entity_type, "entity_id": entity_id,
            },
            audit=False,
        )


def mine(ctx: Context, unread_only: bool = False) -> list[Notification]:
    filters = [Notification.user_id == ctx.user.id]
    if unread_only:
        filters.append(Notification.is_read.is_(False))
    order = (Notification.created_at.desc(), Notification.id.desc())
    return ctx.repo.list(Notification, *filters, order_by=order, limit=50)


def mark_read(ctx: Context, notification_id: int) -> Notification:
    found = ctx.repo.first(
        Notification, Notification.id == notification_id, Notification.user_id == ctx.user.id
    )
    if found is None:
        raise NotFound("Notification introuvable")
    found.is_read = True
    ctx.db.flush()
    return found


def mark_all_read(ctx: Context) -> list[Notification]:
    for notification in mine(ctx, unread_only=True):
        notification.is_read = True
    ctx.db.flush()
    return mine(ctx)
