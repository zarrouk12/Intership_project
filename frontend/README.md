# Frontend — Medicacom AOI Transformation

React 18, Vite, TypeScript, React Router et TanStack Query. Les graphiques sont écrits à la main,
sans bibliothèque.

## Installation

```bash
npm install
cp .env.example .env    # facultatif
npm run dev
```

L'application est servie sur `http://localhost:5173`. Le proxy de développement relaie
`/api` vers `http://127.0.0.1:8000`. Pour viser un autre backend, définissez `VITE_API_TARGET`
**dans le terminal** avant `npm run dev` : le fichier `.env` n'est pas lu à cet endroit.

Gardez l'interface et l'API sur la même adresse. Le cookie de session est strict : le navigateur
ne l'envoie pas à une API d'un autre domaine.

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur de développement avec rechargement à chaud |
| `npm run build` | Vérification des types puis build de production dans `dist/` |
| `npm run preview` | Sert le build de production |
| `npm run typecheck` | Vérification des types seule |
| `npm run lint` | Règles ESLint, sans aucun avertissement toléré |
| `npm run e2e` | Parcours Playwright de `e2e/`. `E2E_CHANNEL=chrome` emploie le Chrome déjà installé |
| `npm run types` | Régénère `src/api/schema.d.ts` ; le backend doit tourner en développement |

## Charte

Les jetons sont définis une seule fois, dans `src/styles/tokens.css` :

| Rôle | Valeur |
|---|---|
| Fond, surface | `#F3F5F9`, `#FFFFFF` |
| Texte, texte secondaire | `#0F1729`, `#566176` |
| Bordure | `#E2E7F0` |
| Accent cobalt, accent foncé | `#2F5BEA`, `#2346C7` |
| Attention, risque, favorable | `#8A4F00`, `#BF2B3D`, `#0A6E5C` |
| Séries de graphique | `#2F5BEA`, `#F2703D`, `#0FB5A6` |

Une seule police, Geist, livrée avec l'application : aucun appel à un service extérieur. Six tailles
de texte, pas davantage.

### Graphiques

Ils vivent dans `src/components/charts`. Trois séries au plus, avec des couleurs vérifiées pour le
daltonisme. La couleur n'est jamais seule : les séries sont nommées et les valeurs importantes
écrites.

## Organisation

```
src/
  app/          routage, menu, cadre des pages
  features/     un dossier par domaine : écrans et appels à l'API
  components/   éléments partagés ; charts/ pour les graphiques
  api/          client HTTP, types générés depuis l'API
  lib/          formats français, état dans l'adresse
  styles/       jetons et feuilles par sujet
```

L'alias `@/` désigne `src/`.

## Session

La session est un cookie `httpOnly` : aucun script ne peut la lire, et l'interface ne stocke aucun
jeton. Le client HTTP ajoute à chaque appel l'en-tête `X-Requested-With`, exigé par l'API sur les
écritures. Quand la session expire, l'utilisateur revient à la connexion, puis à la page demandée.

Menus et boutons suivent les permissions renvoyées par `/auth/me`. C'est un confort : l'API
revérifie tout.

## Page imprimable

La fiche projet s'ouvre dans une page mise en forme pour l'impression, d'où le navigateur peut
produire un PDF.
