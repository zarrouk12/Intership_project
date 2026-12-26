"""Première installation : crée une organisation, ses rôles et son administrateur.

    python -m app.bootstrap --organization "Pharma SA" --code PHARMA \
        --email admin@pharma.example --name "Prénom Nom"

Le mot de passe est demandé au clavier, ou lu dans BOOTSTRAP_PASSWORD. Aucun compte de
démonstration n'est créé.
"""
from __future__ import annotations

import argparse
import getpass
import os

from pydantic import TypeAdapter, ValidationError

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.organization import Organization
from app.models.rbac import User
from app.schemas.auth import NewPassword
from app.seed import sync_permissions, sync_roles


def install(organization: str, code: str, email: str, name: str, password: str, platform: bool = False) -> None:
    with SessionLocal() as db, db.begin():
        org = Organization(name=organization, code=code.upper())
        db.add(org)
        db.flush()
        roles = sync_roles(db, org, sync_permissions(db))
        db.add(
            User(
                organization_id=org.id,
                email=email.strip().lower(),
                full_name=name,
                hashed_password=hash_password(password),
                is_superuser=platform,
                roles=[roles["admin_medicacom" if platform else "admin_entreprise"]],
            )
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="Créer une organisation et son administrateur")
    parser.add_argument("--organization", required=True)
    parser.add_argument("--code", required=True)
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--platform", action="store_true", help="Compte d'administration de la plateforme")
    args = parser.parse_args()

    password = os.environ.get("BOOTSTRAP_PASSWORD") or getpass.getpass("Mot de passe : ")
    try:
        TypeAdapter(NewPassword).validate_python(password)
    except ValidationError as error:
        raise SystemExit(f"Mot de passe refusé : {error.errors()[0]['msg']}") from None
    install(args.organization, args.code, args.email, args.name, password, args.platform)
    print(f"Organisation {args.code.upper()} créée. Connectez-vous avec {args.email}.")


if __name__ == "__main__":
    main()
