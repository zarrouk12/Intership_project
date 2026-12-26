# Rapport technique — Medicacom AOI Transformation

Source LaTeX du rapport de projet. Tout est écrit en LaTeX pur : les diagrammes
(cas d'utilisation, classes, états, séquences, architecture, déploiement, sécurité) sont dessinés en TikZ,
aucun outil externe n'est nécessaire pour les produire.

## Arborescence

```
rapport/
  main.tex                     point d'entrée, variables de page de garde
  preambule.tex                packages, couleurs, styles TikZ, macros
  chapitres/
    00-pages-liminaires.tex    couverture, remerciements, résumé, abstract, tables
    01-introduction.tex        introduction générale
    02-analyse.tex             contexte, problématique, objectifs, modules M1–M12
    03-conception.tex          acteurs, rôles, cas d'utilisation, circuit de décision,
                               modèle de données, architecture
    04-realisation.tex         technologies, moteur de règles, algorithmes, sécurité
    05-interfaces.tex          les écrans + encadrés de présentation orale
    06-tests.tex               stratégie, résultats, difficultés
    07-conclusion.tex          bilan, limites, perspectives
  annexes/
    a-soutenance.tex           guide de démonstration minuté + 30 questions/réponses
    b-references.tex           documentations, normes, référentiels
  images/                      captures d'écran (voir images/README.md)
  diagrammes/                  versions PlantUML des diagrammes
  main.pdf                     le rapport compilé
```

## Avant de compiler

Les informations de la page de garde sont des variables en tête de `main.tex` :
université, école, département, formation, diplôme, auteur, encadrants. Une variable
laissée vide n'est pas imprimée. Restent à renseigner : département, formation, diplôme
et noms des deux encadrants.

## Compilation

```bash
cd rapport
latexmk -pdf main.tex
```

ou, sans latexmk :

```bash
pdflatex main.tex
pdflatex main.tex     # table des matières, figures, références
pdflatex main.tex     # mise en page définitive des tableaux longs
```

Le moteur attendu est **pdfLaTeX** (`inputenc` en UTF-8 + `fontenc` T1).

### Paquets requis

`geometry`, `babel`, `lmodern`, `microtype`, `amsmath`, `amssymb`, `textcomp`,
`setspace`, `xcolor` (option `table`), `graphicx`, `float`, `tikz`, `pgfplots`,
`booktabs`, `array`, `longtable`, `tabularx`, `multirow`, `makecell`, `enumitem`,
`caption`, `subcaption`, `fancyhdr`, `titlesec`, `framed`, `listings`, `hyperref`,
`cleveref`, `etoolbox`.

Tous figurent dans une distribution TeX Live complète ou MiKTeX.

## Captures d'écran

Les vingt captures sont dans `images/`. S'il en manque une, le document compile quand même
et affiche un cadre pointillé au nom du fichier attendu. Voir `images/README.md`.
