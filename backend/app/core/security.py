"""Hachage de mots de passe et émission/vérification des jetons de session."""
from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

import bcrypt
import jwt

from app.core.config import settings

#: bcrypt ignore tout ce qui dépasse 72 octets : au-delà, on refuse plutôt que de tronquer.
MAX_PASSWORD_BYTES = 72


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(settings.BCRYPT_ROUNDS)).decode()


def verify_password(plain: str, hashed: str) -> bool:
    raw = plain.encode()
    if len(raw) > MAX_PASSWORD_BYTES:
        return False
    try:
        return bcrypt.checkpw(raw, hashed.encode())
    except ValueError:
        return False


#: Comparé lorsque le compte n'existe pas, pour que la réponse prenne le même temps.
DUMMY_HASH = hash_password("compte-inexistant")


def create_access_token(user) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": str(user.id),
        "ver": user.token_version,
        "iat": now,
        "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any] | None:
    try:
        return jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
            options={"require": ["sub", "ver", "iat", "exp"]},
        )
    except jwt.PyJWTError:
        return None


def past_half_life(payload: dict[str, Any]) -> bool:
    """Une session active se prolonge : on la renouvelle passé la moitié de sa durée."""
    middle = (payload["iat"] + payload["exp"]) / 2
    return datetime.now(UTC).timestamp() > middle
