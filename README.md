# Medicacom — AOI Transformation

Plateforme SaaS de pilotage de l'adoption de l'IA pour l'industrie pharmaceutique.
Elle couvre le parcours complet : **diagnostic TOGAF → qualification de solution →
priorisation → fiche projet → suivi du cycle de vie → ROI**.

```
backend/    API FastAPI + SQLAlchemy 2 + Alembic (PostgreSQL)
frontend/   React 18 + Vite + TypeScript + TanStack Query
docs/       architecture et contrôle d'accès
```

| Document | Contenu |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Schémas : vue d'ensemble, couches, sécurité, circuit de décision, données, déploiement |
| [docs/RBAC.md](docs/RBAC.md) | Rôles, permissions, périmètres et comptes de démonstration |
| [backend/README.md](backend/README.md) | Installation, réglages et commandes de l'API |
| [frontend/README.md](frontend/README.md) | Interface, charte et graphiques |

---

## Prérequis

| Outil | Version testée |
|---|---|
| Python | 3.12 |
| Node.js | 24 |
| PostgreSQL | 14 ou supérieur |

---

## Démarrage rapide

### 1. Base de données

L'application attend une base `medicacom` accessible avec le rôle `odoo` :

```sql
CREATE DATABASE medicacom;
```

L'URL SQLAlchemy par défaut est `postgresql+psycopg2://odoo:odoo@localhost:5432/medicacom`.

### 2. Backend

```bash
cd backend
python -m venv .venv
```

**Activez l'environnement virtuel** avant toute autre commande. La syntaxe dépend du
terminal : sans activation, `uvicorn`, `alembic` et `pytest` restent introuvables.

| Terminal | Commande d'activation |
|---|---|
| PowerShell | `.\.venv\Scripts\Activate.ps1` |
| Invite de commandes (cmd) | `.venv\Scripts\activate.bat` |
| Git Bash sous Windows | `source .venv/Scripts/activate` |
| Linux et macOS | `source .venv/bin/activate` |

L'invite affiche alors `(.venv)` en tête de ligne. La suite est identique sur tous les
systèmes :

```bash
pip install -r requirements.txt
cp .env.example .env            # ajustez DATABASE_URL si besoin

alembic upgrade head            # crée le schéma
python -m app.seed              # jeu de démonstration pharmaceutique

uvicorn app.main:app --reload --port 8000
```

> **PowerShell refuse d'exécuter le script d'activation ?** La politique d'exécution le
> bloque. Autorisez les scripts locaux pour votre compte, une fois pour toutes :
> ```powershell
> Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
> ```
>
> **Vous préférez ne rien activer ?** Appelez les exécutables du venv directement, ce qui
> fonctionne dans n'importe quel terminal :
> ```powershell
> .\.venv\Scripts\python.exe -m pip install -r requirements.txt
> .\.venv\Scripts\alembic.exe upgrade head
> .\.venv\Scripts\python.exe -m app.seed
> .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
> ```

L'API écoute sur `http://127.0.0.1:8000`. En développement, la documentation interactive est
servie sur `/docs` et le schéma OpenAPI sur `/api/v1/openapi.json`.

Pour reconstruire les données de démonstration à zéro :

```bash
python -m app.seed --reset
```

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env            # facultatif : le proxy Vite pointe déjà sur le port 8000
npm run dev
```

L'interface est servie sur `http://localhost:5173`. Les appels `/api` sont relayés
vers le backend par le proxy de développement de Vite.

### 4. Connexion

Treize comptes de démonstration couvrent les onze rôles, tous avec le mot de passe
`medicacom2026` :

| Compte | Rôle | Périmètre |
|---|---|---|
| `marwen.b@medicacom.com` | Direction Générale | Organisation |
| `admin.entreprise@medicacom.com` | Administrateur entreprise | Organisation |
| `l.trabelsi@medicacom.com` | Responsable de département | Commercial |
| `h.gharbi@medicacom.com` | Responsable de département | Production |
| `c.lambert@medicacom.com` | Responsable de département | Affaires réglementaires |
| `k.zouari@medicacom.com` | DSI / Architecte SI | Organisation |
| `n.hamdi@medicacom.com` | Data Office / Data Engineer | Organisation |
| `y.benali@medicacom.com` | AI Lead / Data Scientist | Organisation |
| `m.dupuis@medicacom.com` | Finance / Contrôle de gestion | Organisation |
| `f.moreau@medicacom.com` | PMO / Chef de projet | Organisation |
| `audit@medicacom.com` | Auditeur / Lecture seule | Organisation |
| `a.rousseau@medicacom.com` | Contributeur métier | R&D |
| `admin@medicacom.com` | Administrateur Medicacom | Plateforme |

Connectez-vous successivement avec plusieurs de ces comptes : le menu, l'écran d'accueil,
les données visibles et les actions proposées changent à chaque fois. Le détail du modèle
de droits est dans [docs/RBAC.md](docs/RBAC.md).

L'écran de connexion propose ces comptes dans un panneau dépliant, alimenté par l'API et
présent uniquement avec `ENVIRONMENT=development` et `DEMO_MODE=true`. Partout ailleurs il
disparaît, sans rien changer au frontend.

---

## Docker

`docker-compose.yml` installe l'application pour la production : nginx sert l'interface et relaie
l'API, le backend tourne sans privilège, PostgreSQL et l'API ne sont pas joignables de l'extérieur.

```bash
cp .env.example .env            # puis renseignez POSTGRES_PASSWORD et SECRET_KEY
docker compose up --build -d
```

Les migrations s'appliquent à chaque démarrage. Il n'existe aucun compte par défaut : créez
l'organisation et son administrateur, le mot de passe est demandé au clavier.

```bash
docker compose exec backend python -m app.bootstrap \
  --organization "Pharma SA" --code PHARMA --email admin@pharma.example --name "Prénom Nom"
```

L'application répond sur `http://localhost:8080`, depuis cette machine seulement. Pour l'ouvrir au
réseau, placez devant elle un proxy HTTPS (Caddy, Traefik, nginx) et indiquez son adresse dans
`REAL_IP_FROM` : sans HTTPS, le navigateur refuse le cookie de session hors de `localhost`.

**Démonstration.** Avec les données et les comptes fictifs, dans une base séparée (renseignez aussi
`DEMO_PASSWORD`) :

```bash
docker compose -f docker-compose.yml -f docker-compose.demo.yml up --build -d
```

---

## Les écrans

L'écran d'accueil dépend des droits : la Direction voit le portefeuille consolidé, les profils
métier voient le tableau de bord de leur périmètre, les autres arrivent sur leur écran de travail.

| Écran | Chemin | Contenu |
|---|---|---|
| Tableau de bord Direction | `/` | Chiffres clés, valeur dans le temps, matrice impact et faisabilité, phases, priorités, risques |
| Tableau de bord Département | `/` | Les mêmes questions, bornées au périmètre de l'utilisateur |
| Diagnostic | `/diagnostic` | Maturité par dimension, points bloquants, preuves, questionnaire, export CSV |
| Opportunités | `/opportunites` | Liste filtrable, doublons probables, dépôt étape par étape |
| Portefeuille | `/portefeuille` | Classement, filtres par département, solution, phase et statut, pondérations |
| Fiches projet | `/fiches` | Contexte, solution, business case, risques, versions, décision du comité, page imprimable |
| Projets | `/projets` | Phases et gates, calendrier, jalons, tâches, risques, incidents |
| Valeur et ROI | `/valeur` | Coûts, gains, ROI, retour sur investissement, indicateurs avant et après |
| Architecture et données | `/architecture` | Processus, applications, sources de données et leur qualité |
| Administration | `/administration` | Organisation, sites, départements, utilisateurs, rôles |
| Journal d'audit | `/audit` | Qui a changé quoi, quand, avec l'ancienne et la nouvelle valeur |

---

## Ce que calcule la plateforme

### Readiness (M2 / M5)

Chaque dimension est notée de 0 à 5, pondérée par son poids et par la confiance
déclarée de la réponse :

```
score global = 100 × Σ(note × poids × confiance) / Σ(5 × poids × confiance)
```

La moyenne affichée par axe est pondérée par le seul poids : elle décrit le niveau
de maturité constaté, pas la solidité du constat. Une dimension sous le seuil de la
campagne est **bloquante** si elle est marquée critique (à remédier avant toute mise
en production), sinon elle est signalée comme **point de vigilance**.

### Qualification de solution (M4)

Un moteur de règles pondérées choisit entre IA classique, computer vision, NLP,
générative, agentique, BI, RPA et amélioration de processus. Chaque type porte des
règles dont certaines sont bloquantes : non satisfaite, une règle bloquante
disqualifie le type. L'API renvoie systématiquement les règles déclenchées, les
alternatives écartées avec leur score, et les garde-fous à mettre en place — un
périmètre GxP ajoute automatiquement les exigences de validation informatique et de
traçabilité ALCOA+.

### Priorisation (M7)

```
score = 0,25 × impact métier    + 0,20 × impact financier + 0,20 × faisabilité
      + 0,15 × alignement       + 0,10 × readiness        + 0,10 × synergies
      − pénalité de risque
```

Le risque brut vaut probabilité (1→5) × impact (1→5), soit 1 à 25 ; la pénalité vaut
`risque / 25 × 15` points. Les poids sont paramétrables par appel et renormalisés à 1
pour rester comparables. `GET /opportunities/{id}/score` renvoie le détail de chaque
contribution.

### Valeur (M10)

```
TCO          = capex + opex annuel × horizon
ROI (%)      = (gains cumulés sur l'horizon − TCO) / TCO × 100
payback      = capex / ((gains annuels − opex annuel) / 12)
```

Le payback porte sur l'investissement initial récupéré par le gain annuel net :
lui faire porter trois années d'opex qui ne sont pas encore engagées le fausserait.

---

## Contrôle d'accès (M1)

Le modèle repose sur trois notions séparées : la **permission** dit ce qui est autorisé,
le **périmètre** dit sur quoi, le **rôle** n'est qu'un paquet nommé de permissions.
Onze rôles fonctionnels, quarante et une permissions granulaires, cinq niveaux de
périmètre. Aucune décision d'autorisation ne s'appuie sur un nom de rôle.

Les listes sont filtrées, consulter un objet hors périmètre répond 404 comme s'il n'existait
pas, et le modifier est refusé.

Masquer un bouton côté React relève du confort d'usage : chaque endpoint porte sa propre
vérification et répond 403 à un appel direct non autorisé. Le détail complet, matrice
comprise, est dans [docs/RBAC.md](docs/RBAC.md).

## Multi-tenant et audit

Chaque table métier porte `organization_id`. L'organisation est lue sur le compte connecté,
jamais dans la requête, et les dépôts l'appliquent à toutes les lectures et écritures. Changer
un identifiant dans l'URL ne mène nulle part.

Toute modification significative alimente `audit_log` : auteur, date, objet, ancienne et nouvelle
valeur, adresse IP. L'API n'offre aucun moyen de modifier ou de supprimer une ligne de ce journal.

## Tests et contrôles

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest                # crée et peuple sa propre base, medicacom_test par défaut
python -m ruff check .

cd ../frontend
npm run lint && npm run build   # build vérifie aussi les types
npx playwright install chromium # une seule fois
npm run e2e                     # connexion, comité et droits, dans un vrai navigateur
```

Les tests n'utilisent jamais la base de développement. `TEST_DATABASE_URL` désigne une autre base
si celle par défaut ne convient pas ; son contenu est effacé à chaque exécution. Les parcours de
bout en bout démarrent seuls l'interface et l'API, sur une troisième base (`medicacom_e2e_test`).

GitHub Actions rejoue ces contrôles sur chaque pull request et à chaque arrivée sur `main`, vérifie
les failles connues des dépendances, puis construit les images Docker et essaie une installation
neuve ([ci.yml](.github/workflows/ci.yml)).

---

## Structure du code

```
backend/app/
  api/routers/    HTTP : une route, sa permission, un appel de service
  api/deps.py     session, permissions, périmètre
  services/       cas d'usage, journal, notifications
  domain/         règles de calcul et circuit de décision, sans base de données
  repositories/   requêtes, toujours bornées au périmètre
  models/         tables SQLAlchemy
  schemas/        formats d'entrée et de sortie
  core/           configuration, sécurité, catalogue des permissions
  seed.py         jeu de démonstration
  bootstrap.py    première organisation et son administrateur

frontend/src/
  app/            routage, menu, cadre des pages
  features/       un dossier par domaine
  components/     éléments partagés et graphiques
  api/            client HTTP et types générés
```

Les raisons de ce découpage et les schémas sont dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Modules couverts

| Module | Router | Objet |
|---|---|---|
| M1 | `auth`, `organization` | Sessions, permissions, périmètres, sites, départements, utilisateurs, rôles |
| M2 / M5 | `diagnostic` | Campagnes AS-IS, réponses pondérées, readiness et dimensions bloquantes |
| M3 | `opportunities` | Questionnaire commun et volet départemental, recueil des besoins |
| M4 | `opportunities` | Moteur de qualification explicable |
| M6 | `crossings` | Processus, applications, sources de données, KPI, dépendances, doublons |
| M7 | `opportunities` | Score de priorité, rangs et vagues, poids paramétrables |
| M8 | `sheets` | Fiche, versions, soumission, décision du comité, page imprimable |
| M9 | `projects` | Phases, jalons, tâches, risques, mitigations, incidents, gates |
| M10 | `value` | Coûts, bénéfices, mesures, business case, ROI portefeuille |
| M11 | `dashboards` | Endpoints d'agrégation des écrans |
| M12 | `admin` | Journal d'audit et notifications |

---

## Jeu de démonstration

Le seed installe un laboratoire à quatre implantations (Tunis, Lyon, Casablanca,
Paris), huit départements, un diagnostic de 14 dimensions et 18 opportunités
couvrant tous les types de solution, avec leurs KPI, business cases, dépendances,
risques et projets. Les chiffres consolidés qui en ressortent :

| Indicateur | Valeur |
|---|---|
| Readiness global | 62 / 100 (niveau 3, opérationnel) |
| Dimensions bloquantes | Gouvernance data (2) et Infrastructure IA (2) |
| Opportunités | 18, réparties 5 / 4 / 3 / 3 / 3 sur le funnel |
| Investissement | 2,4 M€ engagés sur 3,1 M€ budgétés |
| ROI portefeuille | 184 % sur 3 ans, payback moyen 11 mois |

---

## Tests manuels utiles

```bash
# santé de l'API
curl http://127.0.0.1:8000/health

# jeton
curl -X POST http://127.0.0.1:8000/api/v1/auth/token \
  -d "username=marwen.b@medicacom.com&password=medicacom2026"

# tableau de bord (remplacez $TOKEN)
curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8000/api/v1/dashboards/direction
```
