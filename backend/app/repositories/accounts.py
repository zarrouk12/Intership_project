"""Comptes, rôles et tentatives de connexion."""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session

from app.models.governance import LoginAttempt
from app.models.organization import Department, Organization
from app.models.rbac import Permission, Role, User, user_role
from app.repositories.base import ScopedRepository


class AccountRepository(ScopedRepository):
    def users(self) -> list[User]:
        return self.list(User, order_by=User.full_name)

    def approvers(self, department_id: int | None) -> list[User]:
        """Membres du comité compétents sur ce département, hors support Medicacom."""
        return [
            user
            for user in self.list(User, User.is_active, ~User.is_superuser)
            if user.has_permission("sheet.approve")
            and (user.scope_level == "organization" or department_id in user.department_ids)
        ]

    def roles(self) -> list[Role]:
        return self.list(Role, order_by=Role.label)

    def role_counts(self) -> dict[int, int]:
        rows = self.db.execute(
            select(user_role.c.role_id, func.count())
            .join(Role, Role.id == user_role.c.role_id)
            .where(Role.organization_id == self.scope.organization_id)
            .group_by(user_role.c.role_id)
        )
        return {role_id: count for role_id, count in rows}

    def permissions(self, codes: list[str] | None = None) -> list[Permission]:
        stmt = select(Permission).order_by(Permission.module, Permission.code)
        if codes is not None:
            stmt = stmt.where(Permission.code.in_(codes))
        return list(self.db.scalars(stmt))


# ------------------------------------------------------- avant connexion : pas de périmètre
def user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email))


def demo_users(db: Session, organization_code: str) -> list[User]:
    return list(
        db.scalars(
            select(User)
            .join(Organization, Organization.id == User.organization_id)
            .where(User.is_active, Organization.code == organization_code)
            .order_by(User.full_name)
        ).unique()
    )


def departments_of_sites(db: Session, site_ids: set[int]) -> set[int]:
    return set(db.scalars(select(Department.id).where(Department.site_id.in_(site_ids))))


class LoginAttempts:
    def __init__(self, db: Session, email: str, ip: str, since: datetime) -> None:
        self.db, self.email, self.ip, self.since = db, email, ip, since

    def lock(self) -> None:
        """Sérialise les essais d'un même couple email + adresse : une rafale parallèle ne
        contourne pas le compteur. Le verrou tombe à la fin de la transaction."""
        self.db.execute(
            text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"),
            {"key": f"login:{self.email}:{self.ip}"},
        )

    def count(self) -> tuple[int, int]:
        """(échecs sur ce compte depuis cette adresse, échecs depuis cette adresse)."""
        row = self.db.execute(
            select(func.count().filter(LoginAttempt.email == self.email), func.count()).where(
                LoginAttempt.ip_address == self.ip, LoginAttempt.created_at >= self.since
            )
        ).one()
        return row[0], row[1]

    def oldest(self) -> datetime | None:
        return self.db.scalar(
            select(func.min(LoginAttempt.created_at)).where(
                LoginAttempt.ip_address == self.ip, LoginAttempt.created_at >= self.since
            )
        )

    def record(self) -> None:
        self.db.execute(delete(LoginAttempt).where(LoginAttempt.created_at < self.since))
        self.db.add(LoginAttempt(email=self.email, ip_address=self.ip))

    def clear(self) -> None:
        self.db.execute(
            delete(LoginAttempt).where(
                LoginAttempt.email == self.email, LoginAttempt.ip_address == self.ip
            )
        )
