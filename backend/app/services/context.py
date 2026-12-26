"""Contexte d'un cas d'usage : qui agit, sur quel périmètre, depuis quelle adresse.

Un service reçoit ce contexte et rien d'autre. Il ne connaît ni HTTP ni SQL : il lit et
écrit par un dépôt borné, et chaque écriture laisse sa trace dans le journal d'audit.
"""
from __future__ import annotations

from dataclasses import dataclass
from functools import cached_property
from typing import Any, TypeVar

from sqlalchemy.orm import Session

from app.core.errors import Invalid
from app.models.rbac import User
from app.repositories.accounts import AccountRepository
from app.repositories.portfolio import PortfolioRepository
from app.repositories.scope import AccessScope
from app.services.audit import log_action, log_update, snapshot

T = TypeVar("T")


@dataclass
class Context:
    db: Session
    user: User
    scope: AccessScope
    ip: str | None = None

    @property
    def organization_id(self) -> int:
        return self.scope.organization_id

    @cached_property
    def repo(self) -> PortfolioRepository:
        return PortfolioRepository(self.db, self.scope)

    @cached_property
    def accounts(self) -> AccountRepository:
        return AccountRepository(self.db, self.scope)

    # ------------------------------------------------------------------- écriture
    def create(self, model: type[T], values: dict[str, Any], *, audit: bool = True) -> T:
        instance = self.repo.add(model(organization_id=self.organization_id, **values))
        if audit:
            self.log("create", instance, new_value=snapshot(instance))
        return instance

    def update(self, instance: T, changes: dict[str, Any]) -> T:
        columns = instance.__table__.columns
        for key, value in changes.items():
            if value is None and not columns[key].nullable:
                raise Invalid(f"Le champ « {key} » ne peut pas être vide.")
        before = snapshot(instance)
        for key, value in changes.items():
            setattr(instance, key, value)
        self.db.flush()
        self.log_changes(instance, before)
        return instance

    def delete(self, instance: Any) -> None:
        self.log("delete", instance, old_value=snapshot(instance))
        self.repo.delete(instance)

    # ---------------------------------------------------------------------- audit
    def log(
        self,
        action: str,
        instance: Any = None,
        *,
        entity_type: str | None = None,
        label: str | None = None,
        old_value: dict | None = None,
        new_value: dict | None = None,
    ) -> None:
        log_action(
            self.db,
            action=action,
            entity_type=entity_type or instance.__tablename__,
            entity_id=getattr(instance, "id", None),
            entity_label=label or label_for(instance),
            organization_id=self.organization_id,
            user=self.user,
            old_value=old_value,
            new_value=new_value,
            ip_address=self.ip,
        )

    def log_changes(self, instance: Any, before: dict[str, Any]) -> None:
        log_update(
            self.db,
            entity_type=instance.__tablename__,
            instance=instance,
            before=before,
            user=self.user,
            label=label_for(instance),
            ip_address=self.ip,
        )


def label_for(instance: Any) -> str | None:
    for attribute in ("title", "name", "label", "dimension_label", "email", "action", "code"):
        value = getattr(instance, attribute, None)
        if value:
            return str(value)[:240]
    return None
