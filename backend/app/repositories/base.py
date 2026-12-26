"""Dépôt borné : organisation toujours, département dès que le périmètre l'impose.

Deux lectures, à choisir selon la nature de la donnée :

- `scoped`  : données d'un département (opportunités, projets, coûts, risques, fiches...) ;
- `tenant`  : référentiels partagés par toute l'organisation (processus, applications...).

Une donnée de département lue par `tenant` serait une fuite : `list`, `get` et consorts
passent donc par `scoped`, qui se confond avec `tenant` pour les seuls référentiels.
"""
from __future__ import annotations

from typing import Any, TypeVar

from sqlalchemy import ColumnElement, Select, false, or_, select
from sqlalchemy.orm import Session

from app.core.errors import Forbidden, NotFound
from app.models.architecture import KPI
from app.models.governance import Approval, Document
from app.models.opportunity import Opportunity
from app.models.project import Issue, Milestone, Mitigation, Project, Risk, Stage, Task
from app.models.value import Benefit, Cost, Measurement
from app.repositories.scope import AccessScope

T = TypeVar("T")

LABELS: dict[str, str] = {
    "opportunity": "Opportunité", "project": "Projet", "stage": "Phase", "risk": "Risque",
    "kpi": "KPI", "document": "Fiche projet", "site": "Site", "department": "Département",
    "process": "Processus", "application": "Application", "datasource": "Source de données",
    "dependency": "Dépendance", "assessment": "Campagne de diagnostic",
    "assessment_response": "Réponse de diagnostic", "app_user": "Utilisateur", "role": "Rôle",
    "notification": "Notification",
}


def label_of(model) -> str:
    return LABELS.get(model.__tablename__, "Ressource")


class ScopedRepository:
    def __init__(self, db: Session, scope: AccessScope) -> None:
        self.db = db
        self.scope = scope

    # ------------------------------------------------------------------ périmètre
    def tenant(self, model) -> Select:
        return select(model).where(model.organization_id == self.scope.organization_id)

    def scoped(self, model) -> Select:
        stmt = self.tenant(model)
        condition = self.visible(model)
        return stmt if condition is None else stmt.where(condition)

    def visible(self, model) -> ColumnElement[bool] | None:
        """Condition de périmètre d'un modèle. `None` : aucune restriction à appliquer."""
        if self.scope.is_organization_wide:
            return None
        departments = self.scope.department_ids

        if model in (Opportunity, Project):
            return model.department_id.in_(departments) if departments else false()
        if model is KPI:
            return or_(KPI.department_id.in_(departments), KPI.opportunity_id.in_(self._ids(Opportunity)))
        if model in (Cost, Benefit, Risk, Document, Approval):
            return or_(
                model.opportunity_id.in_(self._ids(Opportunity)),
                model.project_id.in_(self._ids(Project)),
            )
        if model in (Stage, Milestone, Task, Issue):
            return model.project_id.in_(self._ids(Project))
        if model is Mitigation:
            return Mitigation.risk_id.in_(self._ids(Risk))
        if model is Measurement:
            return Measurement.kpi_id.in_(self._ids(KPI))
        return None

    def _ids(self, model) -> Select:
        return self.scoped(model).with_only_columns(model.id)

    # -------------------------------------------------------------------- lecture
    def list(self, model: type[T], *filters, order_by=None, limit=None, offset=None) -> list[T]:
        stmt = self.scoped(model).where(*filters)
        if order_by is not None:
            stmt = stmt.order_by(*order_by) if isinstance(order_by, tuple) else stmt.order_by(order_by)
        return list(self.db.scalars(stmt.limit(limit).offset(offset)).unique())

    def first(self, model: type[T], *filters) -> T | None:
        return self.db.scalars(self.scoped(model).where(*filters).limit(1)).unique().first()

    def first_in_tenant(self, model: type[T], *filters) -> T | None:
        """Réservé aux contrôles d'unicité, dont le résultat n'est jamais renvoyé."""
        return self.db.scalars(self.tenant(model).where(*filters).limit(1)).unique().first()

    def get(self, model: type[T], object_id: int) -> T:
        """Hors périmètre comme hors organisation : 404, sans confirmer l'existence."""
        found = self.first(model, model.id == object_id)
        if found is None:
            raise NotFound(f"{label_of(model)} introuvable")
        return found

    def get_for_write(self, model: type[T], object_id: int) -> T:
        """Hors périmètre dans sa propre organisation : 403, avec la raison."""
        found = self.first(model, model.id == object_id)
        if found is not None:
            return found
        if self.first_in_tenant(model, model.id == object_id) is None:
            raise NotFound(f"{label_of(model)} introuvable")
        raise Forbidden(
            f"Périmètre insuffisant pour modifier « {label_of(model)} » : "
            "votre accès est limité à vos départements de rattachement."
        )

    def names(self, model) -> dict[int, str]:
        rows = self.db.execute(self.tenant(model).with_only_columns(model.id, model.name))
        return {row.id: row.name for row in rows}

    # ------------------------------------------------------------------- écriture
    def add(self, instance: T) -> T:
        self.db.add(instance)
        self.db.flush()
        return instance

    def delete(self, instance: Any) -> None:
        self.db.delete(instance)
        self.db.flush()
