# Backend — Medicacom AOI Transformation

API FastAPI, SQLAlchemy 2.0 déclaratif, migrations Alembic, PostgreSQL.

## Installation

```bash
python -m venv .venv
```

Activez ensuite l'environnement virtuel, avec la commande de votre terminal :

| Terminal | Commande |
|---|---|
| PowerShell | `.\.venv\Scripts\Activate.ps1` |
| Invite de commandes (cmd) | `.venv\Scripts\activate.bat` |
| Git Bash sous Windows | `source .venv/Scripts/activate` |
| Linux et macOS | `source .venv/bin/activate` |

```bash
pip install -r requirements.txt
cp .env.example .env
```

Tant que l'environnement n'est pas activé, `uvicorn`, `alembic` et `pytest` ne sont pas
dans le `PATH` : le terminal répond que la commande n'est pas reconnue. Deux issues, au
choix — activer l'environnement, ou appeler les exécutables du venv par leur chemin :

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m pytest
```

Si PowerShell refuse d'exécuter `Activate.ps1`, la politique d'exécution le bloque :

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Variables du `.env` :

| Variable | Rôle |
|---|---|
| `ENVIRONMENT` | `development` en local. **Absent, il vaut `production`** |
| `DATABASE_URL` | URL SQLAlchemy, par défaut `postgresql+psycopg2://odoo:odoo@localhost:5432/medicacom` |
| `TEST_DATABASE_URL` | Base des tests, effacée à chaque exécution ; par défaut la précédente suffixée par `_test` |
| `SECRET_KEY` | Signature des sessions, 32 caractères au moins. Facultative en développement |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Durée d'une session, 120 par défaut ; elle se prolonge tant qu'on l'utilise |
| `COOKIE_SECURE` | Cookie réservé à HTTPS. Vide : oui partout, sauf en développement |
| `BACKEND_CORS_ORIGINS` | Origines autorisées, séparées par des virgules. Vide si l'interface partage l'adresse de l'API |
| `TRUSTED_PROXIES` | Proxys dont l'en-tête `X-Forwarded-For` est cru |
| `DEMO_MODE` | Affiche les comptes de démonstration à la connexion ; sans effet hors développement |
| `DEMO_PASSWORD` | Mot de passe commun des comptes de démonstration, utilisé par le seed |
| `FIRST_SUPERUSER_EMAIL` | Adresse du compte Medicacom créé par le seed |

### En production

L'API refuse de démarrer si `SECRET_KEY` manque, est une valeur déjà publiée ou compte moins de
32 caractères. `/docs`, le schéma OpenAPI et les comptes de démonstration répondent 404.

Aucun compte n'existe au départ. Créez l'organisation et son administrateur ; le mot de passe est
demandé au clavier :

```bash
python -m app.bootstrap --organization "Pharma SA" --code PHARMA \
  --email admin@pharma.example --name "Prénom Nom"
```

L'installation complète avec Docker est décrite dans le [README principal](../README.md#docker).

## Migrations

```bash
alembic upgrade head                            # applique le schéma
alembic revision --autogenerate -m "message"    # après modification des modèles
alembic downgrade -1                            # revient d'une révision
```

`alembic/env.py` lit l'URL depuis la configuration applicative : rien n'est codé en
dur dans `alembic.ini`.

## Données de démonstration

```bash
python -m app.seed            # ne fait rien si l'organisation existe déjà
python -m app.seed --reset    # vide les tables métier puis reconstruit
```

## Lancement

```bash
uvicorn app.main:app --reload --port 8000
```

- Documentation interactive, en développement : `http://127.0.0.1:8000/docs`
- Schéma OpenAPI : `http://127.0.0.1:8000/api/v1/openapi.json`
- Sonde de santé : `http://127.0.0.1:8000/health`

## Organisation du code

| Répertoire | Contenu |
|---|---|
| `app/api/routers` | Une route par action : sa permission, son schéma, un appel de service |
| `app/api/deps.py` | Session, permissions, périmètre |
| `app/services` | Cas d'usage : ils reçoivent un `Context` et ignorent HTTP |
| `app/domain` | Règles pures : scores, maturité, valeur, qualification, circuit de décision |
| `app/repositories` | Toutes les requêtes, bornées à l'organisation et au département |
| `app/models`, `app/schemas` | Tables ; formats Pydantic d'entrée et de sortie |
| `app/core` | Configuration, sécurité, erreurs, catalogue des permissions |

`tests/test_architecture.py` vérifie que ces couches ne se contournent pas. Les schémas sont dans
[ARCHITECTURE.md](../docs/ARCHITECTURE.md).

## Ajouter une route

1. Déclarez la permission : `dependencies=allow("opportunity.update")`.
2. Recevez le contexte (`ctx: Ctx`) et passez-le à un service.
3. Dans le service, lisez par `ctx.repo.get` ou `ctx.repo.list`, et par `ctx.repo.get_for_write`
   avant de modifier. Le périmètre s'applique tout seul.
4. Écrivez par `ctx.create`, `ctx.update` ou `ctx.delete` : le journal suit.

Une route sans permission fait échouer `tests/test_endpoint_protection.py`. Les permissions sont
listées dans [RBAC.md](../docs/RBAC.md).

## Journal d'audit

`ctx.create`, `ctx.update` et `ctx.delete` écrivent dans `audit_log`, dans la même transaction que
la modification. Seuls les champs réellement changés sont conservés, et une requête qui ne change
rien n'écrit pas de ligne. Les mots de passe n'y figurent jamais.

## Explicabilité

Trois endpoints renvoient le raisonnement et pas seulement le résultat :

| Endpoint | Ce qu'il expose |
|---|---|
| `GET /api/v1/opportunities/{id}/score` | Chaque critère avec sa valeur, son poids, sa contribution, le risque brut et la pénalité |
| `POST /api/v1/opportunities/{id}/qualify` | Recalcule la recommandation : règles satisfaites et manquées, alternatives écartées avec leur score, garde-fous |
| `GET /api/v1/diagnostic/readiness` | Chaque dimension avec sa note, son poids, sa confiance, sa preuve et son statut bloquant |

`POST /api/v1/opportunities/qualify/simulate` permet de tester une qualification sans
rien enregistrer, ce qui sert à guider la saisie du questionnaire.
