"""M1 - Ouverture de session, mot de passe et profil."""
from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import AppError, Forbidden, NotFound, TooManyRequests, Unauthorized
from app.core.rbac import ALL_PERMISSIONS, ScopeLevel
from app.core.security import DUMMY_HASH, hash_password, verify_password
from app.models.organization import Organization
from app.models.rbac import User
from app.repositories.accounts import LoginAttempts, demo_users, user_by_email
from app.services.accounts import role_summary
from app.services.audit import log_action
from app.services.context import Context

DEMO_ORGANIZATION = "MEDICACOM"


def authenticate(db: Session, email: str, password: str, ip: str) -> User:
    """Vérifie un couple email / mot de passe, en freinant les essais répétés.

    Le blocage vise un compte depuis une adresse : bloquer le compte entier permettrait à
    n'importe qui d'en priver son titulaire. Une limite plus large borne chaque adresse.
    """
    email = email.strip().lower()[:320]
    now = datetime.now(UTC)
    window = timedelta(minutes=settings.LOGIN_WINDOW_MINUTES)
    attempts = LoginAttempts(db, email, ip, now - window)
    attempts.lock()

    on_account, on_ip = attempts.count()
    if on_account >= settings.LOGIN_MAX_PER_ACCOUNT or on_ip >= settings.LOGIN_MAX_PER_IP:
        wait = max(1, int(((attempts.oldest() or now) + window - now).total_seconds()) + 1)
        raise TooManyRequests(
            f"Trop de tentatives. Réessayez dans {-(-wait // 60)} minute(s).",
            {"Retry-After": str(wait)},
        )

    user = user_by_email(db, email)
    # Le calcul a lieu même sans compte : le temps de réponse ne révèle pas son existence.
    valid = verify_password(password, user.hashed_password if user else DUMMY_HASH)
    if user is None or not valid:
        attempts.record()
        _log(db, "login_failed", user, email, ip)
        db.commit()  # l'échec doit survivre à l'erreur levée juste après
        raise Unauthorized("Email ou mot de passe incorrect")
    if not user.is_active:
        raise Forbidden("Compte désactivé. Contactez l'administrateur de votre organisation.")

    attempts.clear()
    user.last_login_at = now
    _log(db, "login", user, email, ip)
    return user


def _log(db: Session, action: str, user: User | None, email: str, ip: str) -> None:
    log_action(
        db,
        action=action,
        entity_type="app_user",
        entity_id=user.id if user else None,
        entity_label=email[:240],
        organization_id=user.organization_id if user else None,
        user=user if action == "login" else None,
        ip_address=ip,
    )


def revoke_sessions(user: User) -> None:
    """Rend caducs tous les jetons déjà émis pour ce compte."""
    user.token_version += 1


def change_password(ctx: Context, current: str, new: str) -> None:
    if not verify_password(current, ctx.user.hashed_password):
        raise AppError("Mot de passe actuel incorrect")
    ctx.user.hashed_password = hash_password(new)
    revoke_sessions(ctx.user)
    ctx.log("password_change", ctx.user, label=ctx.user.email)


def profile(ctx: Context) -> dict:
    """Ce profil pilote l'interface : elle n'affiche que ce que ces permissions ouvrent."""
    user = ctx.user
    counts = ctx.accounts.role_counts()
    roles = [role_summary(role, counts) for role in user.roles]
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "job_title": user.job_title,
        "is_active": user.is_active,
        "is_superuser": user.is_superuser,
        "last_login_at": user.last_login_at,
        "organization": ctx.db.get(Organization, user.organization_id),
        "sites": user.sites,
        "departments": user.departments,
        "roles": roles,
        # Rôle principal : celui dont le périmètre est le plus large.
        "primary_role": min(roles, key=lambda r: ScopeLevel.rank(r["scope_level"]), default=None),
        "permissions": sorted(ALL_PERMISSIONS if user.is_superuser else user.permission_codes),
        "scope": ctx.scope.as_dict(),
    }


def demo_accounts(db: Session) -> dict:
    """Comptes du jeu de démonstration, pour l'aide à la connexion. Hors démonstration,
    l'endpoint répond comme une route inconnue."""
    if not settings.demo_enabled:
        raise NotFound("Not Found")
    users = demo_users(db, DEMO_ORGANIZATION)
    users.sort(key=lambda u: (ScopeLevel.rank(u.scope_level), u.full_name))
    return {
        "password": settings.DEMO_PASSWORD or None,
        "accounts": [
            {
                "email": user.email,
                "full_name": user.full_name,
                "job_title": user.job_title,
                "role_label": user.roles[0].label if user.roles else "Aucun rôle",
                "scope_label": ScopeLevel.LABELS.get(user.scope_level, user.scope_level),
                "departments": [d.name for d in user.departments],
            }
            for user in users
        ],
    }
