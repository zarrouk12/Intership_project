"""M1 - Session et profil de l'utilisateur connecté."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from fastapi.security import OAuth2PasswordRequestForm

from app.api.deps import ClientIp, Ctx, DbSession, clear_session_cookie, set_session_cookie
from app.core.config import settings
from app.core.security import create_access_token
from app.schemas.auth import DemoAccountsOut, LoginRequest, MeOut, PasswordChange, SessionOut, Token
from app.schemas.common import Message
from app.services import sessions

router = APIRouter(prefix="/auth", tags=["M1 - Authentification"])


@router.post("/login", response_model=SessionOut, summary="Ouvrir une session (cookie httpOnly)")
def login(payload: LoginRequest, response: Response, db: DbSession, ip: ClientIp) -> dict:
    user = sessions.authenticate(db, payload.email, payload.password, ip)
    set_session_cookie(response, user)
    return {"expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60}


@router.post("/token", response_model=Token, summary="Jeton porteur pour les clients d'API (OAuth2)")
def token(db: DbSession, ip: ClientIp, form: Annotated[OAuth2PasswordRequestForm, Depends()]) -> dict:
    user = sessions.authenticate(db, form.username, form.password, ip)
    return {
        "access_token": create_access_token(user),
        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    }


@router.post("/logout", response_model=Message, summary="Fermer la session de ce navigateur")
def logout(response: Response) -> dict:
    clear_session_cookie(response)
    return {"detail": "Session fermée."}


@router.get("/me", response_model=MeOut, summary="Profil, rôles, permissions et périmètre")
def me(ctx: Ctx) -> dict:
    return sessions.profile(ctx)


@router.post("/password", response_model=Message, summary="Changer son propre mot de passe")
def change_password(payload: PasswordChange, request: Request, response: Response, ctx: Ctx) -> dict:
    sessions.change_password(ctx, payload.current_password, payload.new_password)
    if settings.SESSION_COOKIE in request.cookies:
        set_session_cookie(response, ctx.user)
    return {"detail": "Mot de passe mis à jour. Vos autres sessions sont fermées."}


@router.get("/demo-accounts", response_model=DemoAccountsOut, summary="Comptes de démonstration (hors production)")
def demo_accounts(db: DbSession) -> dict:
    return sessions.demo_accounts(db)
