"""M1 - Utilisateurs et rôles.

Trois barrières contre l'escalade de droits :
- seul un superutilisateur modifie un superutilisateur ou attribue un rôle de plateforme ;
- nul ne modifie ses propres rôles ni ses propres rattachements ;
- nul ne modifie un rôle qu'il porte.
"""
from __future__ import annotations

from typing import Any

from app.core.errors import Conflict, Forbidden, Invalid, NotFound
from app.core.rbac import ALL_PERMISSIONS, PLATFORM_ONLY, ROLE_BY_CODE, ScopeLevel
from app.core.security import hash_password
from app.models.organization import Department, Site
from app.models.rbac import Permission, Role, User
from app.repositories.accounts import user_by_email
from app.services.audit import snapshot
from app.services.context import Context


# ------------------------------------------------------------------------- utilisateurs
def user_summary(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "job_title": user.job_title,
        "is_active": user.is_active,
        "is_superuser": user.is_superuser,
        "last_login_at": user.last_login_at,
        "role_codes": user.role_codes,
        "role_labels": [role.label for role in user.roles],
        "department_names": [d.name for d in user.departments],
        "site_names": [s.name for s in user.sites],
        "scope_level": user.scope_level,
    }


def _state(user: User) -> dict[str, Any]:
    return {
        **snapshot(user),
        "roles": user.role_codes,
        "departments": [d.name for d in user.departments],
        "sites": [s.name for s in user.sites],
    }


def _roles(ctx: Context, codes: list[str]) -> list[Role]:
    roles = ctx.accounts.list(Role, Role.code.in_(codes)) if codes else []
    unknown = set(codes) - {role.code for role in roles}
    if unknown:
        raise Invalid(f"Rôle inconnu dans cette organisation : {', '.join(sorted(unknown))}")
    reserved = [r.code for r in roles if r.is_platform or r.scope_level == ScopeLevel.PLATFORM]
    if reserved and not ctx.user.is_superuser:
        raise Forbidden(
            f"Le rôle {', '.join(reserved)} est réservé à l'administration de la plateforme Medicacom."
        )
    return roles


def _attached(ctx: Context, model, ids: list[int]) -> list:
    found = ctx.accounts.list(model, model.id.in_(ids)) if ids else []
    if len(found) != len(set(ids)):
        raise NotFound(f"{'Site' if model is Site else 'Département'} introuvable dans cette organisation")
    return found


def create_user(ctx: Context, data: dict[str, Any]) -> User:
    email = data.pop("email").lower()
    if user_by_email(ctx.db, email):
        raise Conflict("Email déjà utilisé")
    roles = _roles(ctx, data.pop("role_codes"))
    departments = _attached(ctx, Department, data.pop("department_ids"))
    sites = _attached(ctx, Site, data.pop("site_ids"))
    if data.get("department_id"):
        ctx.repo.get(Department, data["department_id"])
    user = User(
        organization_id=ctx.organization_id,
        email=email,
        hashed_password=hash_password(data.pop("password")),
        roles=roles,
        departments=departments,
        sites=sites,
        **data,
    )
    ctx.repo.add(user)
    ctx.log("create", user, label=user.email, new_value=_state(user))
    return user


def update_user(ctx: Context, user_id: int, data: dict[str, Any]) -> User:
    user = ctx.repo.get(User, user_id)
    if user.is_superuser and not ctx.user.is_superuser:
        raise Forbidden("Ce compte relève de l'administration de la plateforme Medicacom.")

    before = _state(user)
    is_self = user.id == ctx.user.id
    role_codes = data.pop("role_codes", None)
    department_ids = data.pop("department_ids", None)
    site_ids = data.pop("site_ids", None)
    password = data.pop("password", None)
    is_active = data.pop("is_active", None)

    if data.get("full_name", "") is None:
        raise Invalid("Le champ « full_name » ne peut pas être vide.")
    if is_self and not ctx.user.is_superuser:
        same = (
            (role_codes is None or set(role_codes) == set(user.role_codes))
            and (department_ids is None or set(department_ids) == {d.id for d in user.departments})
            and (site_ids is None or set(site_ids) == {s.id for s in user.sites})
            and ("department_id" not in data or data["department_id"] == user.department_id)
        )
        if not same:
            raise Forbidden("Vous ne pouvez pas modifier vos propres rôles ni vos rattachements.")

    if is_active is not None and is_active != user.is_active:
        if not ctx.scope.has("user.disable"):
            raise Forbidden("Accès refusé : activer ou désactiver un compte requiert user.disable.")
        if is_self:
            raise Conflict("Vous ne pouvez pas désactiver votre propre compte.")
        user.is_active = is_active
        user.token_version += 1

    if data.get("department_id"):
        ctx.repo.get(Department, data["department_id"])
    for key, value in data.items():
        setattr(user, key, value)
    if role_codes is not None:
        user.roles = _roles(ctx, role_codes)
    if department_ids is not None:
        user.departments = _attached(ctx, Department, department_ids)
    if site_ids is not None:
        user.sites = _attached(ctx, Site, site_ids)
    if password:
        user.hashed_password = hash_password(password)
        user.token_version += 1
        ctx.log("password_reset", user, label=user.email)
    ctx.db.flush()

    after = _state(user)
    changed = {key for key in after if after[key] != before[key]}
    if changed:
        ctx.log(
            "update",
            user,
            label=user.email,
            old_value={key: before[key] for key in changed},
            new_value={key: after[key] for key in changed},
        )
    return user


# -------------------------------------------------------------------------------- rôles
def role_summary(role: Role, counts: dict[int, int]) -> dict:
    return {
        "id": role.id,
        "code": role.code,
        "label": role.label,
        "description": role.description,
        "scope_level": role.scope_level,
        "is_system": role.is_system,
        "is_platform": role.is_platform,
        "permission_codes": role.permission_codes,
        "user_count": counts.get(role.id, 0),
    }


def list_roles(ctx: Context) -> list[dict]:
    counts = ctx.accounts.role_counts()
    return [role_summary(role, counts) for role in ctx.accounts.roles()]


def _permissions(ctx: Context, codes: list[str]) -> list[Permission]:
    unknown = set(codes) - set(ALL_PERMISSIONS)
    if unknown:
        raise Invalid(f"Permission inconnue : {', '.join(sorted(unknown))}")
    reserved = set(codes) & PLATFORM_ONLY
    if reserved and not ctx.user.is_superuser:
        raise Forbidden(
            f"Permission réservée à la plateforme : {', '.join(sorted(reserved))}. "
            "Elle ne peut pas être accordée depuis un tenant client."
        )
    return ctx.accounts.permissions(codes)


def _check_level(ctx: Context, level: str | None) -> None:
    if level == ScopeLevel.PLATFORM and not ctx.user.is_superuser:
        raise Forbidden("Le périmètre plateforme est réservé à l'administration Medicacom.")


def create_role(ctx: Context, data: dict[str, Any]) -> dict:
    _check_level(ctx, data["scope_level"])
    permissions = _permissions(ctx, data.pop("permission_codes"))
    if ctx.repo.first(Role, Role.code == data["code"]):
        raise Conflict("Ce code de rôle existe déjà")
    role = Role(organization_id=ctx.organization_id, permissions=permissions, **data)
    ctx.repo.add(role)
    ctx.log(
        "create",
        role,
        label=role.code,
        new_value={"code": role.code, "scope_level": role.scope_level, "permissions": role.permission_codes},
    )
    return role_summary(role, {})


def update_role(ctx: Context, role_id: int, data: dict[str, Any]) -> dict:
    role = ctx.repo.get(Role, role_id)
    if not ctx.user.is_superuser:
        if role.is_system:
            raise Conflict(
                f"Le rôle « {role.label} » est fourni par la plateforme et n'est pas modifiable. "
                "Créez un rôle personnalisé pour ajuster les droits."
            )
        if role in ctx.user.roles:
            raise Forbidden("Vous portez ce rôle : un autre administrateur doit le modifier.")
    _check_level(ctx, data.get("scope_level"))

    def state() -> dict:
        return {
            "label": role.label,
            "description": role.description,
            "scope_level": role.scope_level,
            "permissions": role.permission_codes,
        }

    before = state()
    codes = data.pop("permission_codes", None)
    for key, value in data.items():
        if value is None and key != "description":
            raise Invalid(f"Le champ « {key} » ne peut pas être vide.")
        setattr(role, key, value)
    if codes is not None:
        role.permissions = _permissions(ctx, codes)
    ctx.db.flush()
    after = state()
    if after != before:
        ctx.log("update", role, label=role.code, old_value=before, new_value=after)
    return role_summary(role, ctx.accounts.role_counts())


def role_templates() -> list[dict]:
    return [
        {
            "code": template.code,
            "label": template.label,
            "description": template.description,
            "scope_level": template.scope_level,
            "scope_label": ScopeLevel.LABELS[template.scope_level],
            "is_platform": template.is_platform,
            "permissions": list(template.permissions),
        }
        for template in ROLE_BY_CODE.values()
    ]
