"""Dépendances communes : session, utilisateur courant, permissions et périmètre.

Toute décision d'autorisation tient en une règle :

    permission (ce qui est autorisé)  x  périmètre (sur quoi)

La permission se vérifie ici, sur chaque route. Le périmètre s'impose dans les dépôts
(`app.repositories.base`). Aucun endpoint ne teste un nom de rôle, et masquer un bouton
côté React ne protège rien.
"""
from __future__ import annotations

import ipaddress
from collections.abc import Callable, Iterable
from typing import Annotated

from fastapi import Depends, Request, Response
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.errors import Forbidden, Unauthorized
from app.core.rbac import ScopeLevel
from app.core.security import create_access_token, decode_access_token, past_half_life
from app.models.rbac import User
from app.repositories.accounts import departments_of_sites
from app.repositories.scope import AccessScope
from app.services.context import Context

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_PREFIX}/auth/token", auto_error=False)

#: `scope="function"` : la transaction est validée avant l'envoi de la réponse. Un code 2xx
#: garantit donc que la donnée est en base.
DbSession = Annotated[Session, Depends(get_db, scope="function")]


# ======================================================================================
# Session
# ======================================================================================

#: En-tête exigé des écritures authentifiées par cookie. Un formulaire hébergé ailleurs ne
#: peut pas le poser : le navigateur demanderait d'abord l'accord de l'API (CORS).
CSRF_HEADER = "X-Requested-With"
CSRF_VALUE = "medicacom"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def set_session_cookie(response: Response, user: User) -> None:
    response.set_cookie(
        settings.SESSION_COOKIE,
        create_access_token(user),
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path=settings.API_V1_PREFIX,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        settings.SESSION_COOKIE,
        path=settings.API_V1_PREFIX,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
    )


def get_current_user(
    request: Request,
    response: Response,
    db: DbSession,
    bearer: Annotated[str | None, Depends(oauth2_scheme)] = None,
) -> User:
    """Jeton `Authorization` pour les clients d'API, cookie pour l'interface."""
    from_cookie = bearer is None
    token = request.cookies.get(settings.SESSION_COOKIE) if from_cookie else bearer
    payload = decode_access_token(token) if token else None
    user = db.get(User, int(payload["sub"])) if payload else None
    if user is None or user.token_version != payload["ver"]:
        raise Unauthorized("Session absente ou expirée", {"WWW-Authenticate": "Bearer"})
    if not user.is_active:
        raise Forbidden("Compte désactivé. Contactez l'administrateur de votre organisation.")
    if from_cookie:
        if request.method not in SAFE_METHODS and request.headers.get(CSRF_HEADER) != CSRF_VALUE:
            raise Forbidden(f"En-tête {CSRF_HEADER} manquant : requête refusée.")
        if past_half_life(payload):
            set_session_cookie(response, user)
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


# ======================================================================================
# Périmètre et contexte
# ======================================================================================

def get_scope(db: DbSession, current_user: CurrentUser) -> AccessScope:
    level = current_user.scope_level
    departments = current_user.department_ids
    if level == ScopeLevel.SITE and current_user.site_ids:
        departments = departments | departments_of_sites(db, current_user.site_ids)
    return AccessScope(
        user=current_user,
        organization_id=current_user.organization_id,
        level=level,
        department_ids=frozenset(departments),
        site_ids=frozenset(current_user.site_ids),
    )


Scope = Annotated[AccessScope, Depends(get_scope)]


def client_ip(request: Request) -> str:
    """Adresse du client. `X-Forwarded-For` n'est cru que s'il vient d'un proxy déclaré :
    on remonte alors la chaîne depuis la fin, jusqu'à la première adresse non déclarée."""
    peer = request.client.host if request.client else "inconnue"
    networks = [ipaddress.ip_network(n, strict=False) for n in settings.trusted_proxies]

    def trusted(address: str) -> bool:
        try:
            return any(ipaddress.ip_address(address) in network for network in networks)
        except ValueError:
            return False

    hops = [h.strip() for h in request.headers.get("x-forwarded-for", "").split(",") if h.strip()]
    while trusted(peer) and hops:
        peer = hops.pop()
    return peer[:60]


ClientIp = Annotated[str, Depends(client_ip)]


def get_context(db: DbSession, current_user: CurrentUser, scope: Scope, ip: ClientIp) -> Context:
    return Context(db=db, user=current_user, scope=scope, ip=ip)


Ctx = Annotated[Context, Depends(get_context)]


# ======================================================================================
# Permissions
# ======================================================================================

def _deny(missing: Iterable[str]) -> Forbidden:
    codes = ", ".join(sorted(missing))
    return Forbidden(f"Accès refusé : cette action requiert les permissions suivantes — {codes}.")


def require_permission(*codes: str) -> Callable[[User], User]:
    """Exige toutes les permissions listées.

    Le collaborateur Medicacom franchit les contrôles de permission, mais reste soumis au
    cloisonnement par organisation des dépôts.
    """

    def _checker(current_user: CurrentUser) -> User:
        missing = [code for code in codes if not current_user.has_permission(code)]
        if missing:
            raise _deny(missing)
        return current_user

    return _checker


def allow(*codes: str) -> list:
    """Raccourci de route : `@router.get("/costs", dependencies=allow("finance.read"))`."""
    return [Depends(require_permission(*codes))]
