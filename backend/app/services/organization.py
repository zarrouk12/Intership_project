"""M1 - Organisation, sites et départements."""
from __future__ import annotations

from typing import Any

from app.models.organization import Department, Organization, Site
from app.services.context import Context


def current(ctx: Context) -> Organization:
    return ctx.db.get(Organization, ctx.organization_id)


def update(ctx: Context, changes: dict[str, Any]) -> Organization:
    return ctx.update(current(ctx), changes)


def list_units(ctx: Context, model) -> list:
    return ctx.repo.list(model, order_by=model.name)


def _check(ctx: Context, model, data: dict[str, Any]) -> None:
    if model is Department and data.get("site_id") is not None:
        ctx.repo.get(Site, data["site_id"])


def create_unit(ctx: Context, model, data: dict[str, Any]):
    _check(ctx, model, data)
    return ctx.create(model, data)


def update_unit(ctx: Context, model, unit_id: int, changes: dict[str, Any]):
    unit = ctx.repo.get(model, unit_id)
    _check(ctx, model, changes)
    return ctx.update(unit, changes)
