"""Périmètre effectif d'un utilisateur : ce sur quoi portent ses permissions."""
from __future__ import annotations

from dataclasses import dataclass

from app.core.errors import Forbidden
from app.core.rbac import ScopeLevel
from app.models.rbac import User


@dataclass(frozen=True)
class AccessScope:
    """Calculé une fois par requête, puis imposé à toutes les lectures et écritures."""

    user: User
    organization_id: int
    level: str
    department_ids: frozenset[int]
    site_ids: frozenset[int]

    @property
    def is_organization_wide(self) -> bool:
        """Vrai lorsque l'utilisateur voit et modifie toute son organisation."""
        return self.level in (ScopeLevel.PLATFORM, ScopeLevel.ORGANIZATION)

    def has(self, code: str) -> bool:
        return self.user.has_permission(code)

    def covers(self, department_id: int | None) -> bool:
        """Un objet sans département n'est couvert que par un périmètre d'organisation."""
        return self.is_organization_wide or department_id in self.department_ids

    def assert_covers(self, department_id: int | None, label: str = "cet élément") -> None:
        if not self.covers(department_id):
            raise Forbidden(
                f"Périmètre insuffisant pour modifier {label} : "
                "votre accès est limité à vos départements de rattachement."
            )

    def as_dict(self) -> dict:
        return {
            "level": self.level,
            "level_label": ScopeLevel.LABELS.get(self.level, self.level),
            "organization_id": self.organization_id,
            "department_ids": sorted(self.department_ids),
            "site_ids": sorted(self.site_ids),
            "is_organization_wide": self.is_organization_wide,
        }
