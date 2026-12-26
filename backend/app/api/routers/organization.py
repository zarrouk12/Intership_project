"""M1 - Organisation, sites, départements, utilisateurs et rôles."""
from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import Ctx, allow
from app.models.organization import Department, Organization, Site
from app.models.rbac import Permission, User
from app.schemas.auth import (
    PermissionOut,
    RoleCreate,
    RoleSummary,
    RoleUpdate,
    UserCreate,
    UserOut,
    UserSummary,
    UserUpdate,
)
from app.schemas.organization import (
    DepartmentCreate,
    DepartmentOut,
    DepartmentUpdate,
    OrganizationOut,
    OrganizationUpdate,
    SiteCreate,
    SiteOut,
    SiteUpdate,
)
from app.services import accounts, organization

router = APIRouter(prefix="/org", tags=["M1 - Organisation & RBAC"])


@router.get("/organization", response_model=OrganizationOut, dependencies=allow("organization.read"),
            summary="Organisation courante")
def read_organization(ctx: Ctx) -> Organization:
    return organization.current(ctx)


@router.patch("/organization", response_model=OrganizationOut, dependencies=allow("organization.manage"),
              summary="Modifier l'organisation")
def update_organization(payload: OrganizationUpdate, ctx: Ctx) -> Organization:
    return organization.update(ctx, payload.model_dump(exclude_unset=True))


# ----------------------------------------------------------------- sites et départements
@router.get("/sites", response_model=list[SiteOut], dependencies=allow("site.read"), summary="Lister les sites")
def list_sites(ctx: Ctx) -> list[Site]:
    return organization.list_units(ctx, Site)


@router.post("/sites", response_model=SiteOut, status_code=201, dependencies=allow("site.manage"),
             summary="Créer un site")
def create_site(payload: SiteCreate, ctx: Ctx) -> Site:
    return organization.create_unit(ctx, Site, payload.model_dump())


@router.patch("/sites/{site_id}", response_model=SiteOut, dependencies=allow("site.manage"),
              summary="Modifier un site")
def update_site(site_id: int, payload: SiteUpdate, ctx: Ctx) -> Site:
    return organization.update_unit(ctx, Site, site_id, payload.model_dump(exclude_unset=True))


@router.get("/departments", response_model=list[DepartmentOut], dependencies=allow("department.read"),
            summary="Lister les départements")
def list_departments(ctx: Ctx) -> list[Department]:
    return organization.list_units(ctx, Department)


@router.post("/departments", response_model=DepartmentOut, status_code=201,
             dependencies=allow("department.manage"), summary="Créer un département")
def create_department(payload: DepartmentCreate, ctx: Ctx) -> Department:
    return organization.create_unit(ctx, Department, payload.model_dump())


@router.patch("/departments/{dept_id}", response_model=DepartmentOut,
              dependencies=allow("department.manage"), summary="Modifier un département")
def update_department(dept_id: int, payload: DepartmentUpdate, ctx: Ctx) -> Department:
    return organization.update_unit(ctx, Department, dept_id, payload.model_dump(exclude_unset=True))


# ------------------------------------------------------------------------- utilisateurs
@router.get("/users", response_model=list[UserSummary], dependencies=allow("user.read"),
            summary="Lister les utilisateurs")
def list_users(ctx: Ctx) -> list[dict]:
    return [accounts.user_summary(user) for user in ctx.accounts.users()]


@router.get("/users/{user_id}", response_model=UserOut, dependencies=allow("user.read"),
            summary="Détail d'un utilisateur")
def read_user(user_id: int, ctx: Ctx) -> User:
    return ctx.accounts.get(User, user_id)


@router.post("/users", response_model=UserOut, status_code=201, dependencies=allow("user.create"),
             summary="Créer un utilisateur")
def create_user(payload: UserCreate, ctx: Ctx) -> User:
    return accounts.create_user(ctx, payload.model_dump())


@router.patch("/users/{user_id}", response_model=UserOut, dependencies=allow("user.update"),
              summary="Modifier un utilisateur")
def update_user(user_id: int, payload: UserUpdate, ctx: Ctx) -> User:
    return accounts.update_user(ctx, user_id, payload.model_dump(exclude_unset=True))


# -------------------------------------------------------------------------------- rôles
@router.get("/roles", response_model=list[RoleSummary], dependencies=allow("role.read"),
            summary="Lister les rôles")
def list_roles(ctx: Ctx) -> list[dict]:
    return accounts.list_roles(ctx)


@router.post("/roles", response_model=RoleSummary, status_code=201, dependencies=allow("role.manage"),
             summary="Créer un rôle")
def create_role(payload: RoleCreate, ctx: Ctx) -> dict:
    return accounts.create_role(ctx, payload.model_dump())


@router.patch("/roles/{role_id}", response_model=RoleSummary, dependencies=allow("role.manage"),
              summary="Modifier un rôle")
def update_role(role_id: int, payload: RoleUpdate, ctx: Ctx) -> dict:
    return accounts.update_role(ctx, role_id, payload.model_dump(exclude_unset=True))


@router.get("/permissions", response_model=list[PermissionOut], dependencies=allow("role.read"),
            summary="Catalogue des permissions")
def list_permissions(ctx: Ctx) -> list[Permission]:
    return ctx.accounts.permissions()


@router.get("/role-templates", dependencies=allow("role.read"),
            summary="Modèles de rôles fournis par la plateforme")
def role_templates() -> list[dict]:
    return accounts.role_templates()


@router.get("/scope", summary="Périmètre effectif de l'utilisateur connecté")
def my_scope(ctx: Ctx) -> dict:
    return {
        **ctx.scope.as_dict(),
        "roles": ctx.user.role_codes,
        "permissions": sorted(ctx.user.permission_codes),
    }
