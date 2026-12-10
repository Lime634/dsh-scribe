<p align="center" dir="ltr">
  <a href="../../README.md">English</a> ·
  <a href="../../README.zh-CN.md">简体中文</a> ·
  <a href="README.ar.md">العربية</a> ·
  <b>Français</b> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <img src="../../icon.svg" width="72" height="72" alt="dsh-scribe">
</p>

<h1 align="center">dsh-scribe</h1>

<p align="center">
  Transformez conversations et documents en <strong>packs de connaissances OKF livrables</strong><br>
  <sub>Plugin DeepSeek Harness · citations littérales · concepts immuables · le panneau d'abord</sub>
</p>

<p align="center">
  <a href="https://github.com/Lime634/dsh-scribe/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Lime634/dsh-scribe/ci.yml?branch=main&style=flat-square&label=CI"></a>
  <a href="https://github.com/Lime634/dsh-scribe/releases"><img alt="Release" src="https://img.shields.io/github/v/release/Lime634/dsh-scribe?style=flat-square"></a>
  <a href="../../LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/Lime634/dsh-scribe?style=flat-square"></a>
  <a href="../../package.json"><img alt="Node >= 20" src="https://img.shields.io/badge/node-%E2%89%A520-339933?style=flat-square"></a>
  <a href="https://www.deepseek.com/harness/"><img alt="DeepSeek Harness plugin" src="https://img.shields.io/badge/DeepSeek%20Harness-plugin-4b6bfb?style=flat-square"></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/dashboard-dark.png">
    <img src="../assets/dashboard-light.png" width="100%" alt="Tableau de bord dsh-scribe : composition des packs, état des projets, production de session et journal d'influence">
  </picture>
</p>

<p align="center"><sub>Tableau de bord : composition des packs, état des projets, production de session et journal d'influence. Capture d'une vraie bibliothèque locale ; le chemin est affiché comme <code>~/okf-lib</code>.</sub></p>

## Pourquoi dsh-scribe

Les conclusions, spécifications et procédures reproductibles produites dans une conversation disparaissent généralement à la fin de la session. dsh-scribe les écrit sous forme de fiches que la personne suivante — ou l'agent suivant — peut lire, et chaque affirmation reste traçable jusqu'à sa source.

Ce n'est pas une « mémoire automatique », et il n'injecte pas de connaissances dans le contexte. Il fait trois choses : lire les événements, écrire les packs, les montrer aux humains.

- **Citations littérales** : une affirmation doit correspondre à une sous-chaîne contiguë de la source, sinon elle est écartée. Les cas interlangues (source anglaise, affirmation chinoise) sont rétrogradés en avertissements.
- **Concepts immuables** : seules les décisions ajouter / retirer / ne rien changer existent ; l'historique va dans `log.md` et n'est jamais écrasé.
- **Rappel explicite** : rien n'est injecté dans le contexte par défaut ; l'activer n'ajoute qu'un petit pointeur vers la bibliothèque, jamais le corps des fiches.

## Fonctionnalités

- 🧠 **Distillation de conversation** : uniquement les nouveaux messages après le curseur, par segments ; reprise possible à tout moment.
- 📄 **Ingestion de documents / URL** : les documents longs sont découpés ; `--span` extrait par identifiants de phrase et le code copie la citation.
- 🔒 **Seuil de citation littérale** : chaque affirmation extraite doit être retrouvée mot pour mot dans la source.
- 🧱 **Concepts immuables** : ajouter / retirer / ne rien changer, consigné dans `log.md`.
- 🪟 **Le panneau d'abord** : recherche, bilan de santé, gestion des packs et estimation des coûts sans commande.
- 🌳 **Vue arborescente** : pack → type → thème → fiche, ressources entièrement intégrées.
- 📊 **Tableau de bord** : composition des packs, avancement des projets, production de session, chronologie et journal d'influence.
- 🧩 **Blueprints et cas** : cas → blueprint → remplissage → plan → acceptation, partagés par les commandes et les outils.
- 🛠️ **Commandes et outils** : deux commandes (`/scribe`, `/blueprint`) et 13 outils `scribe_*`.
- 🪶 **Aucune dépendance d'exécution** : modules Node natifs uniquement ; Node ≥ 20.

## Démonstration

### Panneau latéral

<p align="center">
  <img src="../assets/panel-views.gif" width="340" alt="Panneau latéral : bascule entre Aperçu, Projets, Recherche et Sources">
  <br><sub>Aperçu → Projets → Recherche → Sources (données de démonstration ; GIF en boucle)</sub>
</p>

| Vue | Rôle |
|---|---|
| Aperçu | Taille du pack, bilan de santé, entrée de distillation, bascule du rappel |
| Projets | Cas, blueprints et état des projets par pack ; avancer, ouvrir, exporter, supprimer sur place |
| Recherche | Recherche dans la bibliothèque et distribution des résultats |
| Sources | Activation / désactivation des packs, corps des cas, confirmation humaine |

Les lignes de projet n'affichent pas une rangée de boutons : trois entrées seulement — « Avancer / Terminé », « Ouvrir », « Plus » — le reste va dans le menu.

<p align="center">
  <img src="../assets/panel-projects.png" width="340" alt="Ligne de projet et menu Plus : plan, rapport, acceptation, saisie des résultats, export, suppression">
</p>

### Tableau de bord et vue arborescente

Le tableau de bord est une page autonome à `/okf/dash`, rendue à partir des mêmes données que le panneau latéral. `/scribe viz` rend un pack en HTML autonome : pack → type → thème → fiche, sans CDN ni réseau.

<p align="center">
  <img src="../assets/tree.png" width="720" alt="Vue arborescente : pack de connaissances en design d'interface, exploration par type et thème">
</p>

## Démarrage rapide

Le plugin n'est pas publié sur npm ; la racine du dépôt est la racine du plugin. Dans DSH, ouvrez **Plugins → Installer** et utilisez l'une de ces adresses :

| Méthode | Adresse | Pour quoi |
|---|---|---|
| Commit Git | `github:Lime634/dsh-scribe#<SHA du commit>` | Épingler un commit précis |
| Tarball de release | `file:/chemin/absolu/dsh-scribe-<version>.tgz` | Hors ligne ou intranet |
| Répertoire local | `link:/path/to/dsh-scribe` | Modifier le code |

```jsonc
{
  "dependencies": { "dsh-scribe": "link:/path/to/dsh-scribe" },
  "dsh": { "profile": { "bundles": ["dsh-scribe"] } }
}
```

Le fichier `dsh-scribe-<version>.tgz` de la page Releases est produit par `npm pack` ; il contient uniquement ce dont le plugin a besoin à l'exécution. Après l'installation, le panneau **Connaissances** apparaît dans la barre latérale droite.

## Utilisation

| Commande | Rôle |
|---|---|
| `/scribe run` | Lire les nouveaux messages → extraire des affirmations (citations littérales) → dédupliquer → écrire dans le pack |
| `/scribe ingest <fichier\|URL> [--span]` | Distiller un document dans le même pack |
| `/scribe ask <sujet>` | Rechercher dans la bibliothèque : nombre de résultats, types, titres candidats |
| `/scribe eval` | Évaluation de recherche fixe de 36 questions (avec jeu de validation) |
| `/scribe lint [deliver]` | Vérifier la conformité du pack et les fuites d'informations locales |
| `/scribe viz [pack]` | Rendre le pack en vue arborescente et l'ouvrir dans le navigateur |
| `/scribe verify <chemin>` / `/scribe why <chemin>` | Confirmation humaine ; afficher la citation d'origine |
| `/scribe lib …` / `/blueprint …` | Gérer les packs ; cas, blueprints, plans et acceptation |

Les outils d'écriture ne font qu'un aperçu par défaut ; ajoutez `write` / `--write` pour enregistrer.

## Un cas réel

La refonte du panneau latéral et du tableau de bord de dsh-scribe a elle-même suivi ce workflow :

| Étape | Résultat |
|---|---|
| Cas | 9 cas d'interface : Carbon SideNav, Linear clavier d'abord, motifs de tableau de bord, etc. |
| Blueprint | `panel-remake` : 6 emplacements, de l'inventaire au modèle de navigation puis à l'acceptation double |
| Acceptation | 6/6 emplacements validés ; 24/24 tâches d'interaction validées |
| Résultat | Quatre vues, rangée d'actions à 3 entrées, navigation par sections, requêtes de conteneur |

Les cas et blueprints restent dans la bibliothèque locale (`~/okf-lib/packs/ui-design/`) et ne sont pas livrés avec le plugin.

## Fonctionnement

```text
conversation / document
   │
   ├─ découpage (limite de tokens, avec chevauchement)
   ├─ extraction (le seul appel au modèle)
   ├─ seuil de citation littérale (rejet si aucune correspondance contiguë)
   ├─ déduplication (même source + affirmation proche)
   └─ ajouter / retirer / ne rien changer → écrire le pack → reconstruire index.md / log.md
```

Le budget est calculé avant chaque appel ; s'il est insuffisant, le traitement s'arrête, valide les segments terminés et propose « augmenter la limite » ou « exécuter les N premiers segments ».

## Développement

Node ≥ 20, aucune dépendance d'exécution.

```bash
npm test        # suite complète avec le test runner natif de Node
```

La CI exécute la même suite sur Node 20 / 22 / 24 et vérifie le contenu de `npm pack`. Les options sont documentées dans [`cordis.patch.yml`](../../cordis.patch.yml).

## Contribution

- Lisez [CONTRIBUTING.md](../../CONTRIBUTING.md) avant de contribuer.
- Signalez les problèmes de sécurité en privé via [SECURITY.md](../../SECURITY.md).
- En participant, vous acceptez [CODE_OF_CONDUCT.md](../../CODE_OF_CONDUCT.md).

## Licence

[MIT](../../LICENSE)
