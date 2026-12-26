# Architecture

Ce document explique comment l'application est construite et pourquoi. Chaque schéma se lit
seul et peut être repris dans un rapport : GitHub les affiche directement, et
[mermaid.live](https://mermaid.live) les exporte en SVG ou en PNG à partir de leur code.

1. [Vue d'ensemble](#1-vue-densemble)
2. [Les couches du backend](#2-les-couches-du-backend)
3. [Le parcours d'une requête](#3-le-parcours-dune-requête)
4. [Sessions et connexion](#4-sessions-et-connexion)
5. [La décision du comité](#5-la-décision-du-comité)
6. [La vie d'un projet](#6-la-vie-dun-projet)
7. [Le modèle de données](#7-le-modèle-de-données)
8. [Le frontend](#8-le-frontend)
9. [Déploiement](#9-déploiement)
10. [Contrôles automatiques](#10-contrôles-automatiques)
11. [Choix et limites connues](#11-choix-et-limites-connues)

Les droits, rôle par rôle, sont dans [RBAC.md](RBAC.md).

---

## 1. Vue d'ensemble

La plateforme suit un projet d'IA de l'idée à la valeur mesurée : un département dépose un
besoin, l'application le qualifie et le classe, un comité tranche, puis le projet avance de
phase en phase et ses gains se vérifient sur des indicateurs.

C'est une seule application, sans service externe : ni file de messages, ni envoi d'e-mail,
ni appel à un modèle d'IA. Les recommandations viennent de règles écrites, donc explicables.

```mermaid
flowchart LR
    dep["Départements<br/>déposent les besoins"]
    exp["DSI, Data Office, AI Lead,<br/>Finance, PMO<br/>instruisent et pilotent"]
    com["Direction<br/>décide et arbitre"]
    adm["Administrateur entreprise<br/>gère comptes et rôles"]
    aud["Auditeur<br/>consulte"]

    subgraph app["Medicacom AOI"]
        web["Interface web<br/>React"]
        api["API<br/>FastAPI"]
        db[("PostgreSQL")]
        web -->|"JSON sur /api/v1"| api
        api --> db
    end

    dep --> web
    exp --> web
    com --> web
    adm --> web
    aud --> web
```

| Partie | Technologies |
|---|---|
| Interface | React 18, TypeScript, Vite, TanStack Query, React Router ; graphiques écrits en SVG et CSS |
| API | Python 3.12, FastAPI, Pydantic 2, SQLAlchemy 2, Alembic |
| Données | PostgreSQL 16 |
| Mise en service | Docker Compose, nginx, GitHub Actions |

---

## 2. Les couches du backend

Chaque couche a un seul rôle et n'appelle que celles du dessous.

```mermaid
flowchart TB
    routers["<b>api/routers</b><br/>HTTP : lire la demande, exiger une permission, appeler un service"]
    services["<b>services</b><br/>Cas d'usage : enchaîner les étapes, journaliser, notifier"]
    domain["<b>domain</b><br/>Règles pures : score, maturité, ROI, circuit de décision"]
    repositories["<b>repositories</b><br/>Requêtes, toujours bornées à l'organisation et au département"]
    models["<b>models</b><br/>Tables SQLAlchemy"]
    pg[("PostgreSQL")]

    routers --> services
    services --> domain
    services --> repositories
    repositories --> domain
    repositories --> models
    models --> pg
```

| Dossier (`backend/app/`) | Ce qu'on y trouve | Ce qui y est interdit |
|---|---|---|
| `api/routers` | Une route par action, sa permission, son schéma de réponse | SQLAlchemy, dépôts, règles métier |
| `services` | Soumettre une fiche, franchir une gate, construire un tableau de bord | FastAPI, écriture de requêtes SQL |
| `domain` | Calculs et règles, testables sans base | Base de données, HTTP |
| `repositories` | Lectures et écritures bornées, agrégats SQL | |
| `models`, `schemas` | Tables ; formats d'entrée et de sortie | |
| `core` | Configuration, sécurité, catalogue des permissions, erreurs | |

Ces interdits ne reposent pas sur la discipline : `tests/test_architecture.py` relit les
imports de chaque fichier et échoue au premier écart.

**L'idée centrale.** Un dépôt ne peut pas être construit sans le périmètre de l'utilisateur
(`AccessScope`). Ses méthodes `list`, `first` et `get` l'appliquent d'office. Oublier le filtre
de département, cause classique de fuite, n'est donc plus une erreur qu'on commet par distraction.
Quelques lectures portent volontairement sur toute l'organisation, par exemple pour repérer un
doublon : elles passent par une méthode au nom distinct, `tenant`.

---

## 3. Le parcours d'une requête

Exemple : un responsable modifie une opportunité. Chaque étape peut refuser.

```mermaid
sequenceDiagram
    autonumber
    actor U as Navigateur
    participant R as Route
    participant S as Service
    participant D as Dépôt
    participant B as PostgreSQL

    U->>R: PATCH /opportunities/12, cookie et X-Requested-With
    R->>B: Compte du jeton
    B-->>R: Utilisateur, rôles, départements
    alt Session absente, expirée ou révoquée
        R-->>U: 401
    else Compte désactivé, en-tête absent ou permission manquante
        R-->>U: 403
    else Champ inconnu ou valeur invalide
        R-->>U: 422
    end
    R->>S: update(contexte, 12, changements)
    S->>D: get_for_write(Opportunity, 12)
    D->>B: SELECT borné à l'organisation et aux départements
    alt Autre organisation, ou objet inexistant
        D-->>U: 404, sans confirmer l'existence
    else Autre département
        D-->>U: 403, avec la raison
    end
    S->>B: UPDATE, puis ligne dans le journal d'audit
    Note over R,B: La transaction est validée avant l'envoi de la réponse
    R-->>U: 200
```

Deux questions différentes, posées à deux endroits :

- **A-t-il le droit de faire cette action ?** La permission, vérifiée par la route.
- **Sur cet objet-là ?** Le périmètre, imposé par le dépôt.

En simple lecture, un objet d'un autre département répond 404, comme s'il n'existait pas.
La modification et sa trace dans le journal partagent la même transaction : l'une n'existe
jamais sans l'autre.

---

## 4. Sessions et connexion

```mermaid
sequenceDiagram
    autonumber
    actor U as Navigateur
    participant A as API
    participant B as PostgreSQL

    U->>A: POST /auth/login
    A->>B: Échecs récents, pour ce compte et cette adresse
    alt 5 échecs sur le compte, ou 50 depuis l'adresse, en 15 minutes
        A-->>U: 429, avec le délai d'attente
    else Mot de passe faux ou compte inconnu
        A->>B: Échec enregistré et journalisé
        A-->>U: 401, même message et même durée dans les deux cas
    else Mot de passe correct
        A->>B: Échecs effacés, connexion journalisée
        A-->>U: 200, cookie de session de 2 heures
    end
    U->>A: Requêtes suivantes, avec le cookie
    A-->>U: Cookie renouvelé une fois la moitié de sa durée passée
```

| Risque | Réponse |
|---|---|
| Vol de session par un script | Cookie `httpOnly` : aucun script ne peut le lire |
| Requête forgée par un autre site | Cookie `SameSite=Strict`, et en-tête `X-Requested-With` exigé sur chaque écriture |
| Session encore ouverte après un changement de mot de passe ou une désactivation | Le jeton porte le numéro de version du compte ; l'augmenter ferme toutes les sessions |
| Essais de mots de passe | Compteurs en base, donc conservés après un redémarrage |
| Adresse falsifiée pour échapper aux compteurs | `X-Forwarded-For` n'est cru que s'il vient d'un proxy déclaré ; nginx le réécrit |
| Mise en service avec une clé connue | L'API refuse de démarrer si `SECRET_KEY` manque, est publique ou compte moins de 32 caractères |

La production est le réglage par défaut : oublier `ENVIRONMENT` ferme `/docs` et les comptes de
démonstration, et impose HTTPS au cookie. Les clients d'API obtiennent un jeton porteur sur
`/auth/token`, soumis aux mêmes contrôles.

---

## 5. La décision du comité

Le statut d'une fiche ne se saisit jamais. Il résulte d'une de ces transitions, définies dans
`domain/workflow.py`.

```mermaid
stateDiagram-v2
    state "Brouillon" as brouillon
    state "Soumise au comité" as soumis
    state "En révision" as revision
    state "Approuvée" as approuve
    state "Rejetée" as rejete

    [*] --> brouillon
    brouillon --> soumis : Soumettre
    soumis --> approuve : Approuver
    soumis --> revision : Demander une révision, avec motif
    soumis --> rejete : Rejeter, avec motif
    revision --> brouillon : Nouvelle version
    revision --> soumis : Soumettre à nouveau
    rejete --> [*]
```

- Soumettre **fige une version** de la fiche. C'est elle que le comité décide, et elle ne change
  plus tant qu'il n'a pas répondu.
- Les membres compétents du comité sont prévenus à la soumission, l'auteur à la décision.
- Le rejet est définitif.

Une approbation déclenche tout le reste, dans une seule transaction :

```mermaid
sequenceDiagram
    autonumber
    actor R as Responsable
    participant A as Application
    actor C as Comité

    R->>A: Soumet la fiche
    A->>A: Fige la version, opportunité « En attente »
    A-->>C: Notification
    C->>A: Approuve
    A->>A: Fiche « Approuvée »
    opt Aucun projet n'existe encore
        A->>A: Crée le projet et ses cinq phases
    end
    A->>A: L'opportunité prend la phase du projet
    A-->>R: Notification
```

---

## 6. La vie d'un projet

Un projet compte cinq phases. On passe à la suivante en franchissant la **gate** de la phase en
cours ; aucune ne se saute, et la phase ne se modifie pas à la main.

```mermaid
flowchart LR
    accord(["Fiche<br/>approuvée"])
    q["Qualification"]
    c["Cadrage"]
    o["POC"]
    l["Pilote"]
    r["Production"]
    t(["Terminé"])

    accord --> c
    q --> c --> o --> l --> r --> t
```

Chaque flèche entre deux phases est une gate validée.

La qualification est normalement achevée avant l'ouverture du projet : l'accord du comité le fait
entrer en cadrage. Un projet créé directement peut commencer par elle.

À côté de sa phase, un projet a un statut :

```mermaid
stateDiagram-v2
    state "Actif" as actif
    state "Suspendu" as suspendu
    state "Arrêté" as arrete
    state "Terminé" as termine

    [*] --> actif
    actif --> suspendu : Suspendre
    suspendu --> actif : Reprendre
    actif --> arrete : Gate refusée, avec motif
    actif --> termine : Dernière gate validée
    arrete --> [*]
    termine --> [*]
```

À une gate, le comité peut aussi demander un complément : le projet reste dans sa phase et la
demande est conservée. Après chaque décision, l'opportunité d'origine reprend la phase du projet,
pour que le portefeuille et les tableaux de bord disent la même chose.

---

## 7. Le modèle de données

Toutes les tables métier portent `organization_id` : c'est la frontière entre clients. Ce lien,
présent partout, n'est pas dessiné. Les attributs montrés sont les plus parlants, pas tous.

### Du besoin à la décision

```mermaid
erDiagram
    department ||--o{ opportunity : "porte"
    opportunity ||--o| ai_recommendation : "est qualifiée par"
    opportunity ||--o{ dependency : "dépend de"
    opportunity ||--o{ document : "est présentée par"
    opportunity ||--o| project : "devient"
    document ||--|{ version : "conserve"
    document ||--o{ approval : "reçoit"

    opportunity {
        string code
        string title
        string phase
        string status
        float priority_score
        int priority_rank
    }
    document {
        string status
        int current_version
    }
    version {
        int number
        json content
    }
    approval {
        string decision
        int version_number
        string stage_code
        string comment
    }
```

### Le projet

```mermaid
erDiagram
    department ||--o{ project : "porte"
    project ||--o{ approval : "reçoit, par gate"
    project ||--|{ stage : "traverse"
    project ||--o{ milestone : "planifie"
    project ||--o{ task : "planifie"
    project ||--o{ issue : "rencontre"
    project ||--o{ risk : "surveille"
    risk ||--o{ mitigation : "est réduit par"
    opportunity ||--o{ risk : "surveille"

    project {
        string code
        string phase
        string status
        float progress
    }
    stage {
        string code
        bool gate_passed
        json gate_criteria
    }
    risk {
        int probability
        int impact
        string severity
    }
```

### Valeur et indicateurs

```mermaid
erDiagram
    opportunity ||--o{ cost : "coûte"
    opportunity ||--o{ benefit : "rapporte"
    project ||--o{ cost : "coûte"
    project ||--o{ benefit : "rapporte"
    opportunity ||--o{ kpi : "vise"
    department ||--o{ kpi : "suit"
    kpi ||--o{ measurement : "est relevé par"
    kpi ||--o{ benefit : "justifie"
    project ||--o{ measurement : "produit"

    cost {
        string label
        float amount_eur
        bool recurring
    }
    benefit {
        string label
        float annual_amount_eur
        float realization_rate
    }
    kpi {
        string name
        float baseline_value
        float target_value
        float current_value
    }
    measurement {
        date measured_on
        float value
    }
```

### Organisation et droits

```mermaid
erDiagram
    organization ||--o{ site : "possède"
    organization ||--o{ department : "possède"
    organization ||--o{ app_user : "emploie"
    organization ||--o{ role : "définit"
    site ||--o{ department : "héberge"
    app_user ||--o{ user_role : ""
    role ||--o{ user_role : ""
    role ||--o{ role_permission : ""
    permission ||--o{ role_permission : ""
    app_user ||--o{ user_department : ""
    department ||--o{ user_department : ""
    app_user ||--o{ user_site : ""
    site ||--o{ user_site : ""
    app_user ||--o{ notification : "reçoit"

    app_user {
        string email
        string hashed_password
        bool is_active
        bool is_superuser
        int token_version
    }
    role {
        string code
        string scope_level
        bool is_system
    }
    permission {
        string code
        string module
    }
```

### Diagnostic et existant

```mermaid
erDiagram
    site ||--o{ assessment : "est évalué par"
    department ||--o{ assessment : "est évalué par"
    assessment ||--|{ assessment_response : "contient"
    department ||--o{ process : "exécute"
    process ||--o{ opportunity : "inspire"
    application ||--o{ datasource : "alimente"

    assessment {
        string campaign
        float blocking_threshold
    }
    assessment_response {
        string dimension_code
        string axis
        float score
        float weight
        float confidence
        string evidence
    }
    process {
        string name
        bool is_gxp
    }
    datasource {
        string name
        float quality_score
        bool personal_data
    }
```

Trois tables techniques complètent l'ensemble : `audit_log` (le journal), `login_attempt` (les
échecs de connexion) et `code_sequence`, qui attribue les codes comme `OPP-2026-014` sans jamais
en réutiliser un.

---

## 8. Le frontend

```
frontend/src/
  app/          routage, menu, cadre des pages
  features/     un dossier par domaine : ses écrans et ses appels à l'API
  components/   éléments partagés ; components/charts pour les graphiques
  api/          client HTTP, types générés depuis l'API
  lib/          formats français, état dans l'adresse
  styles/       jetons (couleurs, tailles) et feuilles par sujet
```

- **Chaque écran se charge à la demande** et déclare la permission qu'il exige. C'est un confort :
  l'autorisation qui compte est celle de l'API.
- **Les données du serveur restent dans TanStack Query.** Il n'y a pas d'autre magasin d'état global.
- **Filtres, tri et onglets vivent dans l'adresse** : une vue se partage par son lien.
- **Les types viennent de l'API** (`npm run types`). Un champ renommé côté serveur casse la
  compilation, pas l'écran d'un utilisateur.
- **Les graphiques n'utilisent aucune bibliothèque.** Presque tous proposent leurs chiffres en
  tableau, et aucun ne repose sur la seule couleur.

---

## 9. Déploiement

```mermaid
flowchart LR
    u["Navigateur"]
    tls["Proxy HTTPS<br/>à fournir, hors du poste local"]

    subgraph docker["Docker Compose"]
        web["<b>web</b><br/>nginx, port 8080<br/>interface et relais /api"]
        back["<b>backend</b><br/>uvicorn, port 8000"]
        mig["<b>migrations</b><br/>alembic, puis s'arrête"]
        db[("<b>db</b><br/>PostgreSQL 16")]
    end

    u -->|HTTPS| tls
    tls -->|HTTP| web
    web -->|"/api"| back
    back --> db
    mig -->|"met le schéma à jour"| db
    mig -.->|"doit réussir avant"| back
```

- **Une seule porte d'entrée.** Seul `web` publie un port, et par défaut sur la machine elle-même.
- **Une seule origine.** Interface et API partagent l'adresse : le cookie reste strict et aucune
  ouverture CORS n'est nécessaire.
- **Aucun secret par défaut.** Compose refuse de démarrer sans mot de passe de base ni clé.
- **Peu de privilèges.** Le backend et nginx ne tournent pas en root ; le code du backend ne lui
  appartient pas.
- **La démonstration est à part**, dans `docker-compose.demo.yml`, avec sa propre base.

Les commandes sont dans le [README](../README.md#docker).

---

## 10. Contrôles automatiques

```mermaid
flowchart LR
    p["Pull request<br/>ou arrivée sur main"]
    p --> b["Backend<br/>style, tests sur PostgreSQL"]
    p --> f["Frontend<br/>style, types, build"]
    p --> e["Parcours<br/>connexion, comité, droits,<br/>dans un vrai navigateur"]
    p --> a["Audit<br/>failles connues des dépendances"]
    p --> d["Docker<br/>images, installation neuve,<br/>première connexion"]
```

Au-delà des tests métier, trois familles protègent la structure :

| Fichier (`backend/tests/`) | Ce qu'il garantit |
|---|---|
| `test_architecture.py` | Les couches ne se contournent pas |
| `test_endpoint_protection.py` | Aucune route n'existe sans contrôle, hors une liste explicite |
| `test_security_regressions.py` | Les failles trouvées à la revue de sécurité restent fermées |

Les parcours de `frontend/e2e/` rejouent dans un navigateur ce que ces tests vérifient sur l'API :
se connecter, mener un dossier du dépôt à sa première gate, et se heurter à ses limites d'accès.

---

## 11. Choix et limites connues

| Choix | Pourquoi |
|---|---|
| Une seule application plutôt que des microservices | Une équipe, une base, des transactions qui couvrent plusieurs domaines. Les couches gardent la possibilité d'extraire un module |
| Cloisonnement par colonne plutôt qu'une base par client | Simple à exploiter. En contrepartie, tout repose sur les dépôts, d'où leur construction et leurs tests |
| Règles écrites plutôt que modèle d'IA pour recommander | Chaque recommandation montre ses raisons, exigence du secteur pharmaceutique |
| Sessions en cookie plutôt qu'un jeton dans le navigateur | Un script malveillant ne peut pas emporter la session |

Ce que l'application ne fait pas encore :

- **Pas de vue sur plusieurs organisations.** L'administrateur de la plateforme a tous les droits,
  mais dans sa propre organisation seulement. Créer un client passe par `python -m app.bootstrap`.
- **Cinq permissions ne commandent encore aucune action de l'API.** Elles sont listées dans
  [RBAC.md](RBAC.md#permissions-sans-effet-propre).
- **Le journal est protégé par l'application, pas par la base.** L'API n'offre aucun moyen de le
  modifier, mais un accès direct à PostgreSQL le permettrait.
- **Suspendre un projet n'est possible que par l'API** : l'interface n'a pas de bouton pour cela.
- **Notifications dans l'application seulement**, sans e-mail.
