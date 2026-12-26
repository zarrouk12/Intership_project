# Contrôle d'accès : rôles, permissions et périmètres

Ce document décrit le contrôle d'accès de la plateforme : les trois notions du modèle,
la matrice rôle × permission, les comptes de démonstration et les tests. Le reste de la
construction est décrit dans [ARCHITECTURE.md](ARCHITECTURE.md).

---

## 1. Le modèle en trois notions

Le système repose sur trois notions distinctes, volontairement séparées :

| Notion | Ce qu'elle exprime | Où elle vit |
|---|---|---|
| **Permission** | Ce qui est autorisé — créer une opportunité, valider une gate | `permission`, catalogue dans [`app/core/rbac.py`](../backend/app/core/rbac.py) |
| **Périmètre** | Sur quoi — plateforme, organisation, site, département, contributions | `role.scope_level`, `user_department`, `user_site` |
| **Rôle** | Un paquet nommé de permissions, assorti d'un périmètre par défaut | `role`, `role_permission`, `user_role` |

```mermaid
flowchart LR
    u["Utilisateur"]
    r["Rôle<br/>et son niveau de périmètre"]
    p["Permission"]
    d["Départements et sites<br/>de rattachement"]
    q{"Action permise,<br/>sur cet objet ?"}

    u -->|"porte un ou plusieurs"| r
    r -->|"regroupe"| p
    u -->|"est rattaché à"| d
    p -->|"ce qui est autorisé"| q
    r -->|"jusqu'où"| q
    d -->|"où"| q
```

Un utilisateur peut porter **plusieurs rôles**. Ses permissions sont l'union de celles de
ses rôles ; son périmètre effectif est **le plus large** de ceux de ses rôles. Un
responsable qui reçoit en plus un rôle transverse voit donc son périmètre s'élargir,
jamais se réduire.

### Ce qui n'est jamais fait

Aucune décision d'autorisation ne s'appuie sur un nom de rôle. On ne trouve nulle part
dans le code :

```python
if user.role == "admin":        # jamais
```

Les endpoints déclarent la permission qu'ils exigent :

```python
@router.post("/users", dependencies=allow("user.create"), ...)
def create_user(payload: UserCreate, ctx: Ctx) -> User:
```

---

## 2. Les cinq niveaux de périmètre

| Niveau | Portée | Rôles concernés |
|---|---|---|
| `platform` | Toute son organisation, et les actions réservées à Medicacom | Administrateur Medicacom |
| `organization` | Une organisation entière | Admin entreprise, Direction, DSI, Data Office, AI Lead, Finance, PMO, Auditeur |
| `site` | Les sites de rattachement | Disponible pour les rôles personnalisés |
| `department` | Les départements de rattachement | Responsable de département |
| `own` | Les départements de rattachement, comme `department` (voir ci-dessous) | Contributeur métier |

**Le niveau `own` n'est pas encore plus étroit que `department`.** Les objets n'enregistrent pas
leurs contributeurs : un contributeur voit donc tous les dossiers de ses départements. Ce qui le
distingue d'un responsable, ce sont ses permissions.

### Lecture et écriture ne répondent pas pareil

| Situation | Réponse |
|---|---|
| Liste | Filtrée : dans la démonstration, la Direction voit 18 opportunités, le responsable Commercial 2 |
| Consulter un objet d'un autre département | **404**, comme s'il n'existait pas |
| Modifier un objet d'un autre département | **403**, avec la raison |
| Consulter ou modifier un objet d'une autre organisation | **404** |
| Action sans la permission | **403** |

**Exception voulue : les dépendances.** Le graphe et la détection de doublons couvrent toute
l'organisation, sinon deux départements referaient le même projet sans le savoir. Le score des
dossiers hors périmètre y est masqué.

**Les chiffres financiers suivent `finance.read`.** Sans elle, coûts, gains et ROI sont retirés
des fiches projet, versions enregistrées et page imprimable comprises.

Le périmètre est calculé dans [`app/api/deps.py`](../backend/app/api/deps.py) et imposé à toutes
les requêtes par [`app/repositories/base.py`](../backend/app/repositories/base.py).

---

## 3. Matrice rôle × permission

Onze rôles, quarante et une permissions.

| Rôle | Périmètre | Permissions | Rôle de plateforme |
|---|---|---|---|
| Administrateur Medicacom | plateforme | 41 | oui |
| Administrateur entreprise | organisation | 23 | non |
| Direction Générale | organisation | 22 | non |
| Responsable de département | département | 18 | non |
| DSI / Architecte SI | organisation | 16 | non |
| AI Lead / Data Scientist | organisation | 16 | non |
| Auditeur / Lecture seule | organisation | 16 | non |
| Finance / Contrôle de gestion | organisation | 15 | non |
| PMO / Chef de projet | organisation | 15 | non |
| Data Office / Data Engineer | organisation | 14 | non |
| Contributeur métier | contributions | 11 | non |

### Détail par domaine

Légende : **É** écriture, **L** lecture seule, **—** aucun accès.

| Domaine | Admin Medicacom | Admin entr. | Direction | Resp. dépt | Contributeur | DSI | Data Office | AI Lead | Finance | PMO | Auditeur |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Organisation, sites, départements | É | É | L | L | L | L | L | L | L | L | L |
| Utilisateurs et rôles | É | É | L | — | — | — | — | — | — | — | L |
| Diagnostic | É | L | L | É | É | É | É | L | L | L | L |
| Opportunités | É | L | L | É | Création | Modification | L | Modification | L | L | L |
| Recommandation IA | É | L | L | L | L | L | L | **L + recalcul** | L | L | L |
| Architecture applicative | É | L | L | L | L | **É** | L | L | L | L | L |
| Sources de données | É | L | L | L | L | L | **É** | L | L | L | L |
| Portefeuille | É | L | L + priorisation | L | — | L | L | L | L | L | L |
| Fiche projet | É | L | L + décision | É | L | L | L | É | L | É | L |
| Projets | É | L | L + gates | L | L | L + gates | L | L + gates | L | **É** | L |
| Valeur et ROI | É | L | L | L | — | — | — | — | **É** | L | L |
| Journal d'audit | L | L | L | — | — | — | — | — | — | — | L |

<details>
<summary>Matrice complète, permission par permission</summary>

| Permission | Adm. Medicacom | Adm. entreprise | Direction | Resp. dépt | Contributeur | DSI | Data Office | AI Lead | Finance | PMO | Auditeur |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `organization.read` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| `organization.manage` | ● | ● |  |  |  |  |  |  |  |  |  |
| `site.read` | ● | ● | ● | ● |  | ● | ● | ● | ● | ● | ● |
| `site.manage` | ● | ● |  |  |  |  |  |  |  |  |  |
| `department.read` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| `department.manage` | ● | ● |  |  |  |  |  |  |  |  |  |
| `user.read` | ● | ● | ● |  |  |  |  |  |  |  | ● |
| `user.create` | ● | ● |  |  |  |  |  |  |  |  |  |
| `user.update` | ● | ● |  |  |  |  |  |  |  |  |  |
| `user.disable` | ● | ● |  |  |  |  |  |  |  |  |  |
| `role.read` | ● | ● | ● |  |  |  |  |  |  |  | ● |
| `role.manage` | ● | ● |  |  |  |  |  |  |  |  |  |
| `admin.access` | ● | ● |  |  |  |  |  |  |  |  |  |
| `platform.admin` | ● |  |  |  |  |  |  |  |  |  |  |
| `diagnostic.read` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| `diagnostic.answer` | ● |  |  | ● | ● | ● | ● |  |  |  |  |
| `diagnostic.validate` | ● |  |  | ● |  |  |  |  |  |  |  |
| `opportunity.read` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| `opportunity.create` | ● |  |  | ● | ● |  |  |  |  |  |  |
| `opportunity.update` | ● |  |  | ● |  | ● |  | ● |  |  |  |
| `opportunity.validate` | ● |  | ● |  |  |  |  |  |  |  |  |
| `recommendation.read` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| `recommendation.override` | ● |  |  |  |  |  |  | ● |  |  |  |
| `architecture.read` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| `architecture.manage` | ● |  |  |  |  | ● |  |  |  |  |  |
| `data.read` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| `data.manage` | ● |  |  |  |  |  | ● |  |  |  |  |
| `portfolio.read` | ● | ● | ● | ● |  | ● | ● | ● | ● | ● | ● |
| `portfolio.prioritize` | ● |  | ● |  |  |  |  |  |  |  |  |
| `sheet.read` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| `sheet.write` | ● |  |  | ● |  |  |  | ● |  | ● |  |
| `sheet.approve` | ● |  | ● |  |  |  |  |  |  |  |  |
| `project.read` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| `project.manage` | ● |  |  |  |  |  |  |  |  | ● |  |
| `project.validate_gate` | ● |  | ● |  |  | ● |  | ● |  |  |  |
| `finance.read` | ● | ● | ● | ● |  |  |  |  | ● | ● | ● |
| `finance.manage` | ● |  |  |  |  |  |  |  | ● |  |  |
| `finance.validate` | ● |  | ● |  |  |  |  |  | ● |  |  |
| `dashboard.direction` | ● |  | ● |  |  |  |  |  |  |  |  |
| `dashboard.department` | ● |  | ● | ● |  | ● | ● | ● | ● | ● | ● |
| `audit.read` | ● | ● | ● |  |  |  |  |  |  |  | ● |

</details>

Cette matrice vient de `app.core.rbac.role_matrix()`, qui fait foi.

### Permissions sans effet propre

Cinq permissions existent dans le catalogue sans commander d'action dans l'API :

| Permission | Aujourd'hui |
|---|---|
| `admin.access`, `platform.admin` | Ne servent qu'à l'interface |
| `diagnostic.validate`, `opportunity.validate`, `finance.validate` | Aucune étape de validation séparée n'existe encore |

Les accorder ou les retirer ne change donc rien à ce que l'API autorise.

### Séparations volontaires

Certaines frontières méritent d'être explicites, car elles répondent à des exigences
métier plutôt qu'à une commodité technique :

- **Finance ne touche ni la recommandation IA ni l'architecture.** Elle instruit la
  valeur, pas le choix technique. Un appel à `POST /opportunities/{id}/qualify` par un
  compte Finance répond 403.
- **L'AI Lead n'administre pas les comptes.** Il peut relancer le calcul d'une recommandation,
  pas gérer les utilisateurs.
- **La Direction n'administre pas les utilisateurs.** Elle arbitre et décide.
- **L'auditeur ne peut rien écrire.** Aucune création, modification, suppression ni
  validation, quel que soit le module.
- **L'administrateur d'entreprise ne peut pas s'échapper de son tenant.** Il ne peut ni
  s'attribuer le rôle `admin_medicacom`, ni placer `platform.admin` dans un rôle qu'il
  crée, ni modifier un rôle système, ni toucher au compte d'un administrateur Medicacom.
- **Personne n'augmente ses propres droits.** On ne modifie ni ses rôles, ni ses rattachements,
  ni un rôle que l'on porte. Seul l'administrateur Medicacom échappe à cette règle.
- **L'administrateur Medicacom reste dans son organisation.** Il a toutes les permissions, mais
  aucun écran ni aucune route ne donne accès aux données d'un autre client.

---

## 4. Isolation multi-tenant

Chaque table métier porte `organization_id`. L'organisation est celle du compte connecté : elle ne
figure ni dans le jeton ni dans la requête. Les dépôts l'ajoutent à chaque lecture, donc connaître
l'identifiant d'une ressource d'une autre organisation ne sert à rien :

```
GET    /api/v1/opportunities/{id_d_un_autre_tenant}   → 404
PATCH  /api/v1/opportunities/{id_d_un_autre_tenant}   → 404
DELETE /api/v1/opportunities/{id_d_un_autre_tenant}   → 404
POST   /api/v1/org/users  avec un department_id étranger → 404
POST   /api/v1/org/users  avec un role_code étranger     → 422
```

Ces cas sont couverts par
[`tests/test_tenant_isolation.py`](../backend/tests/test_tenant_isolation.py).

---

## 5. Comptes de démonstration

Mot de passe commun : `medicacom2026`.

| Compte | Rôle | Périmètre | Atterrit sur |
|---|---|---|---|
| `admin@medicacom.com` | Administrateur Medicacom | Plateforme | Tableau de bord Direction |
| `admin.entreprise@medicacom.com` | Administrateur entreprise | Organisation | Administration |
| `marwen.b@medicacom.com` | Direction Générale | Organisation | Tableau de bord Direction |
| `l.trabelsi@medicacom.com` | Responsable de département | Commercial | Tableau de bord Département |
| `h.gharbi@medicacom.com` | Responsable de département | Production | Tableau de bord Département |
| `c.lambert@medicacom.com` | Responsable de département | Affaires réglementaires | Tableau de bord Département |
| `a.rousseau@medicacom.com` | Contributeur métier | R&D | Opportunités |
| `k.zouari@medicacom.com` | DSI / Architecte SI | Organisation | Tableau de bord Département |
| `n.hamdi@medicacom.com` | Data Office / Data Engineer | Organisation | Tableau de bord Département |
| `y.benali@medicacom.com` | AI Lead / Data Scientist | Organisation | Tableau de bord Département |
| `m.dupuis@medicacom.com` | Finance / Contrôle de gestion | Organisation | Tableau de bord Département |
| `f.moreau@medicacom.com` | PMO / Chef de projet | Organisation | Tableau de bord Département |
| `audit@medicacom.com` | Auditeur / Lecture seule | Organisation | Tableau de bord Département |

Ces comptes n'existent que pour le développement et la démonstration. Le mot de passe est
lu dans `DEMO_PASSWORD`. L'écran de connexion ne les propose qu'avec `ENVIRONMENT=development` et
`DEMO_MODE=true`.

---

## 6. Ce que voit chaque rôle

La navigation est construite à partir des permissions renvoyées par `/auth/me` : une
entrée de menu n'apparaît que si son écran est réellement accessible.

| Écran | Adm. Medicacom | Adm. entreprise | Direction | Resp. dépt | Contributeur | DSI | Data Office | AI Lead | Finance | PMO | Auditeur |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Tableau de bord | ● |  | ● | ● |  | ● | ● | ● | ● | ● | ● |
| Portefeuille | ● | ● | ● | ● |  | ● | ● | ● | ● | ● | ● |
| Valeur et ROI | ● | ● | ● | ● |  |  |  |  | ● | ● | ● |
| Diagnostic | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Opportunités | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Fiches projet | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Projets | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| Architecture et données | ● |  |  |  |  | ● | ● |  |  |  |  |
| Administration | ● | ● | ● |  |  |  |  |  |  |  | ● |
| Journal d'audit | ● | ● | ● |  |  |  |  |  |  |  | ● |

L'auditeur voit ces écrans sans aucun bouton d'action.

Les actions suivent la même règle. Par exemple, « Nouvelle opportunité » n'apparaît que
pour qui détient `opportunity.create`, le recalcul du classement que pour
`portfolio.prioritize`, et la décision du comité que pour
`sheet.approve`.

**Masquer un bouton n'est pas une protection.** C'est un confort d'usage. Un appel direct
à l'API sans la permission reçoit 403 dans tous les cas.

---

## 7. Journal d'audit

Chaque action significative alimente `audit_log` en insertion seule : l'API n'expose ni
mise à jour ni suppression sur cette table.

Sont tracés : création et modification d'utilisateur, ajout ou retrait de rôle,
changement de département ou de site, activation et désactivation, création et
modification de rôle, connexion réussie ou refusée, changement de mot de passe, et toutes les modifications
métier des modules M2 à M12.

Chaque entrée conserve l'auteur, l'horodatage, l'organisation, l'entité visée, l'adresse
IP quand elle est disponible, et le couple ancienne valeur → nouvelle valeur limité aux
champs réellement modifiés. Une requête qui ne change rien n'écrit pas de ligne.

L'écran `/audit` restitue ce journal avec un rendu lisible du delta.

---

## 8. Instruction du diagnostic

Sans campagne, la page Diagnostic propose d'en ouvrir une aux rôles portant
`diagnostic.answer` ; les autres y lisent qui peut le faire. La campagne reçoit d'office
le questionnaire standard, dont aucune dimension n'est encore évaluée.

L'action « Compléter le diagnostic » ouvre le questionnaire de la campagne. Chaque
dimension y porte sa note de 0 à 5, son poids, sa confiance et sa preuve. Seules les
lignes réellement modifiées partent au backend, via `PATCH /diagnostic/responses/{id}`.

Une règle gouverne ce calcul : **une confiance nulle signifie « dimension non encore
instruite »**. Une telle dimension sort du score et des moyennes d'axe, au lieu de
compter comme un zéro, et fait baisser le taux de complétion. Sans cette règle, ouvrir
une nouvelle dimension dans le référentiel ferait mécaniquement chuter le readiness de
toutes les campagnes.

Le taux de complétion est donc **calculé**, jamais saisi :

```
complétion = dimensions instruites / dimensions totales
```

Les rôles portant `diagnostic.answer` — responsable de département, contributeur métier,
DSI, Data Office — renseignent le questionnaire. Les autres l'ouvrent en consultation :
le bouton devient « Voir le questionnaire », les champs sont désactivés et le bouton
d'enregistrement disparaît. La Direction et l'administrateur d'entreprise sont dans ce
cas : ils consultent le diagnostic, ils ne le remplissent pas.

Le bouton « Exporter en CSV » produit un CSV séparé par points-virgules, avec BOM UTF-8, qui
s'ouvre directement dans Excel en locale française. Il contient une ligne par dimension
avec son état, suivie d'un bloc de synthèse.

---

## 9. Opportunités : cycle de vie et priorisation

### CRUD complet

| Action | Endpoint | Permission | Écran |
|---|---|---|---|
| Lister | `GET /opportunities` | `opportunity.read` | Opportunités, Portefeuille |
| Consulter | `GET /opportunities/{id}` | `opportunity.read` | Fiche projet |
| Créer | `POST /opportunities` | `opportunity.create` | Nouvelle opportunité |
| Modifier | `PATCH /opportunities/{id}` | `opportunity.update` | Modifier l'opportunité |
| Supprimer | `DELETE /opportunities/{id}` | `opportunity.update` | Formulaire, avec confirmation |

Le formulaire de modification est pré-rempli depuis l'API et **n'envoie que les champs
réellement changés**. Le journal d'audit reste ainsi lisible : une ligne par champ
modifié, au lieu d'un enregistrement complet à chaque sauvegarde. Le bouton reste
désactivé tant que rien n'a bougé, et l'écran affiche le nombre de champs concernés.

Créer ou modifier relance la qualification et le score : changer les réponses fait
changer le type de solution recommandé. C'est vérifié par les tests — passer d'un besoin
de prédiction à un besoin de rédaction fait passer la recommandation de « IA classique »
à « Générative ».

La suppression demande une confirmation nommant l'opportunité et ce qui disparaît avec
elle, puis est tracée dans le journal d'audit. Un dossier soumis, approuvé ou rejeté, ou qui porte
un projet, ne se supprime plus : l'API répond 409.

Le statut et la phase ne font pas partie des champs modifiables. Ils résultent du circuit décrit
dans [ARCHITECTURE.md](ARCHITECTURE.md#5-la-décision-du-comité).

### Priorisation pondérée

Depuis le portefeuille, la Direction ouvre un panneau qui expose les six critères du
score. Les poids sont réglables, renormalisés à 100 % à l'affichage comme côté serveur,
et le panneau affiche ensuite les mouvements de rang réellement produits.

Le panneau permet aussi d'ajuster la taille de vague et de recalculer le critère de
synergie depuis le graphe de dépendances. Cette dernière option reste désactivée par
défaut : elle écrase les valeurs évaluées en atelier, ce qui doit rester un acte
explicite.

---

## 10. Tests

L'installation et les commandes sont dans le [README backend](../backend/README.md). Les tests qui
portent sur les droits :

```bash
cd backend
python -m pytest tests/test_permissions.py          # droits par rôle
python -m pytest tests/test_scope.py                # périmètre départemental
python -m pytest tests/test_tenant_isolation.py     # cloisonnement des organisations
python -m pytest tests/test_security_regressions.py # failles corrigées, qui doivent le rester
python -m pytest tests/test_endpoint_protection.py  # aucune route sans contrôle
```

Ils tournent sur leur propre base, créée et peuplée pour l'occasion, jamais sur celle de
développement.

### Garde-fous automatisés

[`tests/test_endpoint_protection.py`](../backend/tests/test_endpoint_protection.py)
vérifie quatre propriétés structurelles de l'API, indépendamment du métier :

1. Aucune route n'est exposée sans contrôle de permission, hors une liste explicite
   d'endpoints ouverts (connexion, profil propre, notifications propres).
2. Aucune dépendance n'est traitée comme un paramètre de requête. Ce cas s'est produit
   pendant le développement : une annotation `Scope` non importée dans un router avait
   été interprétée par FastAPI comme un `?scope=`, rendant l'endpoint inutilisable sans
   lever d'erreur.
3. Aucune dépendance n'est traitée comme un corps de requête.
4. Toutes les routes métier sont sous le préfixe versionné `/api/v1`.
