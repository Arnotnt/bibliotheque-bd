# Mockups — référence visuelle

Maquettes réalisées dans Claude Design et validées par Arnaud le 2026-11-14.
**Elles font référence** pour l'implémentation des écrans (US-02, US-03, US-04, US-06, US-07, US-08).

- Canvas interactif (privé, à partager depuis Claude) : https://claude.ai/artifact/CZ3m8eWLgXbqne4tLWMdE2
- Sources des maquettes : [`source/`](source/). Ce sont des fichiers Claude Design (`.dc.html`) qui ne s'ouvrent pas seuls dans un navigateur, mais ils donnent les styles exacts, les textes et la logique de calcul.

| Écran | Fichier site | Source maquette | Variantes sur le canvas | Issues |
|---|---|---|---|---|
| 1. Ma collection | `index.html` | [`01-collection.dc.html`](source/01-collection.dc.html) | mobile, aucun résultat, sombre, desktop | US-02, US-03, US-06, US-07 |
| 2. Page série | `serie.html?id=…` | [`02-page-serie.dc.html`](source/02-page-serie.dc.html) | Blacksad (noté, 1 manquant), Undertaker (lu non possédé), Blake et Mortimer (sans note, à lire), sombre, desktop | US-04, US-06, US-07 |
| 3. Tableau de bord | `stats.html` | [`03-tableau-de-bord.dc.html`](source/03-tableau-de-bord.dc.html) | mobile, sombre, desktop | US-08 |
| 5. À acheter | `envies.html` | [`05-envies.html`](source/05-envies.html) (HTML statique, données réelles du 2026-11-14) | captures : défaut, avec classiques, mobile, sombre | US-18 |
| 7. Thème « Planche » (validé le 2026-11-15, appliqué) | toutes les pages | [`07-theme-planche.css`](source/07-theme-planche.css) (surcouche chargée après `css/style.css`) | captures : [collection](07-planche-collection.png), [série Blacksad](07-planche-serie-blacksad.png), [tableau de bord sombre](07-planche-tableau-sombre.png), [mobile](07-planche-mobile.png) | US-27 |
| 8. Couverture de chaque tome (validée le 2026-11-30, appliquée) | `serie.html`, `stats.html` (À acheter) | [`08-couvertures-tomes.css`](source/08-couvertures-tomes.css) + [`08-couvertures-tomes.js`](source/08-couvertures-tomes.js) (surcouche chargée après `js/app.js`, sur une copie du site) | captures : [page série Undertaker](08-tomes-serie.png) (tomes en cartes, 4 par ligne), [page série mobile](08-tomes-serie-mobile.png) (3 par ligne), [à acheter](08-tomes-achats.png), [à acheter mobile](08-tomes-achats-mobile.png) | US-33 |
| 9. Accessibilité du thème (appliqué, sans maquette) | `reco.html` | — | captures avant/après des recos rejetées : [clair avant](09-rejetees-avant.png), [clair après](09-rejetees-apres.png), [sombre avant](09-rejetees-avant-sombre.png), [sombre après](09-rejetees-apres-sombre.png) | US-34 |
| 10. Look « L'étagère » (validé le 2026-12-29, appliqué) | toutes les pages | [`10-look-etagere.js`](source/10-look-etagere.js) (accueil et page série ; les autres pages ont été maquettées directement dans le site) | [accueil](10-etagere-accueil.png) · [boutons et réglages sur téléphone](10-etagere-boutons.png) (US-41) · [page série](10-etagere-serie.png) · [téléphone](10-etagere-telephone.png) · [mode sombre](10-etagere-sombre.jpg) · [tirage au sort](10-etagere-tirage.jpg) · [tableau de bord](10-etagere-tableau.jpg) · [notes en piles](10-etagere-notes.jpg) · [bilan](10-etagere-bilan.jpg) · [recommandations (statuts fictifs)](10-etagere-recos.jpg) | US-36 à US-41 |

### Captures (desktop, mode clair)

| Ma collection | Page série — Blacksad | Page série — Blake et Mortimer | Tableau de bord |
|---|---|---|---|
| [![Ma collection](01-collection.png)](01-collection.png) | [![Blacksad](02-page-serie-blacksad.png)](02-page-serie-blacksad.png) | [![Blake et Mortimer](02-page-serie-blake.png)](02-page-serie-blake.png) | [![Tableau de bord](03-tableau-de-bord.png)](03-tableau-de-bord.png) |

Les autres variantes (mobile, sombre, aucun résultat, Undertaker) sont sur le canvas.

## Charte

Depuis le 2026-12-29, le site applique le look **« L'étagère »** (US-36 à US-39), qui remplace le thème « Planche » (US-27). Le PO veut un site ludique, pour lui et sa famille. Captures : ligne 10 du tableau ci-dessus. Les descriptions d'écrans plus bas datent des premières maquettes : en cas d'écart, la ligne 10 fait foi.

### Principes
- Les couvertures sont le décor, tout le reste se tait : aplats francs, coins quasi droits, pas de trame ; la seule ombre est celle des planches.
- **Planche en bois** fine sous tout ce qui est un album (`--planche` : arête claire, bois, chant, ombre douce ; US-41).
- **Boutons** en pastille, sans contour, zone à toucher de 44 px au moins ; l'actif est plein `--ink`. Couvertures et encarts gardent leurs angles droits.
- **Rangement** : Une série = une couverture de face, puis la **tranche** de chaque autre tome.
- **Couleur des tranches** : `data/teintes.json`, relevée sur la couverture ; couleur de repli stable si la série n'y est pas. Texte blanc ou encre selon la luminance.
- **Accueil** : étagère par défaut sur écran large (700 px et plus), cartes sur téléphone ; un bouton change de vue et le choix est retenu sur l'appareil. Les séries notées 10 sont en haut.
- **On lit quoi ce soir ?** : tire un album possédé parmi les séries affichées, de préférence notées 7 ou plus.
- **Piles** : les notes et la pile à lire sont des albums couchés ; dans le bilan, chaque barre est une pile aux couleurs des albums lus.
- **Recommandations** : l'album sur sa planche, le mot du libraire (Patrick Hand) scotché dessous ; rejetées masquées par défaut.
- **Mode sombre** : une lampe éclaire l'étagère depuis l'en-tête.
- Mouvements seulement en réponse à une action, coupés avec `prefers-reduced-motion: reduce`.

### Typographie (Google Fonts)
- Titres, chiffres, tranches : **Londrina Solid** 400/900.
- Texte : **Atkinson Hyperlegible** 400/700, 16 px, interligne 1.45.
- Écriture à la main (mot du libraire, avis du tirage) : **Patrick Hand**.

### Couleurs (variables CSS, clair / sombre)

| Variable | Rôle | Clair | Sombre |
|---|---|---|---|
| `--bg` | mur (fond de page) | `#DDE6E3` | `#1A2438` |
| `--surf` | cartes, encarts | `#FFFFFF` | `#24304A` |
| `--surf2` | fond de barre | `#C9D7D4` | `#33415E` |
| `--ink` | texte, trait | `#17223B` | `#EEF2F0` |
| `--ink2` | texte secondaire | `#46526B` | `#B4BFD0` |
| `--own` | **possédé** | `#74481C` | `#DDB184` |
| `--read` | **lu** | `#1D5F73` | `#86C8DA` |
| `--onread` | texte sur `--read` | `#FFFFFF` | `#0E1A28` |
| `--readtint` | fond « lu, non possédé » | `#D3E6EA` | `#21465A` |
| `--toread` | **à lire** | `#F4BE37` | `#F4BE37` |
| `--ontoread` | texte sur `--toread` | `#17223B` | `#17223B` |
| `--toreadtxt` | texte « à lire » | `#6F4B00` | `#F4C95A` |
| `--toreadtint` | fond « à lire » | `#FCEFCB` | `#443A1C` |
| `--miss` | **manquant** | `#AD2A18` | `#F59C8A` |
| `--misstint` | fond « manquant » | `#F9E1DC` | `#4A2A2A` |
| `--cover` | couverture par défaut | `#B9C8C6` | `#33415E` |
| `--covertxt` | initiales par défaut | `#2F3C55` | `#D5DCE6` |
| `--jaune` | onglet actif, bouton du tirage | `#F4BE37` | `#F4BE37` |
| `--rouge` | notes, chiffres, marque-page | `#B92F1C` | `#F08A74` |
| `--onrouge` | texte sur `--rouge` | `#FFFFFF` | `#17223B` |
| `--cyan` | anneau de focus de la recherche | `#2C7DA0` | `#7CC4E0` |
| `--arete` | arête claire de la planche | `#E9C08E` | `#C79560` |
| `--bois` | planche | `#C99559` | `#9A6A3A` |
| `--chant` | chant de la planche | `#97683A` | `#5E3E1F` |
| `--bandeau` | en-tête et pied de page | `#17223B` | `#0E1524` |

### Codes visuels des statuts (légende commune aux écrans)
- **Possédé · lu** : plein `--read`.
- **Possédé · à lire** : plein `--toread`.
- **Lu, non possédé** : fond `--readtint`, bordure pleine 2 px `--read`.
- **Manquant** : hachures à 135° `--miss` / `--misstint`, bordure **pointillée** `--miss`.
  Les statuts se distinguent aussi par la forme (bordure pleine ou pointillée, hachures), pas seulement par la couleur.

### Mise en page
- Conteneur `max-width: 1120px`, marges 16 px.
- En-tête (thème Planche) : « Bibliothèque BD d'Arnaud » en lettrage, cartouche `N séries · N albums · N % lus`, bouton thème clair/sombre (44×44, rond), onglets en cases **Collection** / **Tableau de bord** / **Recommandations** (onglet actif noir sur jaune).
- Pied de page : « Consultation seule · Données mises à jour le <date> ».
- Cibles tactiles ≥ 44 px, contraste texte ≥ 4.5:1, vrais `<button>`, `<a>`, `<label>`.

## Écran 1 — Ma collection (`index.html`)
- Champ « Rechercher une série » (titre ou auteur, sans accents ni casse).
- Filtres en pastilles, un seul actif (`aria-pressed`) : Tout · Possédées · Lues · À lire · Incomplètes. Défilement horizontal sur mobile.
- Légende des couleurs, puis compteur « N séries · ordre alphabétique ».
- Grille de cartes `repeat(auto-fill, minmax(160px, 1fr))`. Chaque carte mène à la page série :
  - couverture 3:4 (initiales en attendant US-12), pastille de note `N/10` en haut à droite si notée ;
  - titre, auteurs ;
  - `possédés/parus`, barre empilée lu / à lire / lu non possédé / manquant ;
  - `N lus`, mention « Incomplète » si `0 < possédés < parus`, badge « Lu, non possédé » s'il y en a.
- Aucun résultat : encart « Aucune série trouvée », rappel de la recherche, bouton « Effacer la recherche ».

## Écran 2 — Page série (`serie.html?id=…`)
- Lien retour « ← Collection ».
- Colonne gauche : couverture, titre, auteurs, éditeur, pastilles statut + genres ; bloc **Ma note** (grand chiffre `/10` + avis en citation) ou « Pas encore noté » en pointillés ; compteurs possédés / lus / à lire / lus non possédés / manquants.
- Colonne droite « Tomes » : frise de cases numérotées 1..N, puis liste des tomes `TN Titre` avec une étiquette de statut. Les tomes manquants ont une ligne en pointillés et une icône.
- Les deux colonnes passent l'une sous l'autre sur mobile (flex-wrap).

## Écran 3 — Tableau de bord (`stats.html`)
- 4 chiffres clés : séries, albums possédés, albums lus, % de la collection lue (avec barre lu / à lire).
- **Pile à lire** : total, top des séries par nombre d'albums possédés non lus, avec barre ; « + N albums dans N autres séries ».
- **Séries incomplètes** : nombre de séries et de tomes manquants, barre possédé / manquant par série.
- **Répartition des notes** : histogramme 1 à 10, nombre de séries au-dessus des barres, moyenne.

## Écran 5 — À acheter (`envies.html`, US-18)
Validée par Arnaud le 2026-11-14. Maquette en HTML statique sur la vraie feuille de style (`css/style.css`), à ouvrir via `python3 -m http.server` : `docs/mockups/source/05-envies.html` (`?classiques=1`, `?theme=dark`).

| Défaut | Avec les classiques | Mobile | Sombre |
|---|---|---|---|
| [![À acheter](05-envies.png)](05-envies.png) | [![Avec classiques](05-envies-classiques.png)](05-envies-classiques.png) | [![Mobile](05-envies-mobile.png)](05-envies-mobile.png) | [![Sombre](05-envies-sombre.png)](05-envies-sombre.png) |

- Total en tête (tomes et séries), case « Ajouter les classiques », bouton « Imprimer la liste ».
- Une carte par série, triées par note : mini-couverture, titre, auteurs, note, pastilles des tomes à acheter (style « manquant »), tomes lus non possédés en style « lu, non possédé », résumé « Tomes 1 à 8 · 8 tomes, dont 3 déjà lus ».
- Encart « Bientôt en librairie » : les tomes annoncés (`a_paraitre`) des séries sans `regard`.

## Écarts assumés avec les maquettes
- Les données affichées dans les maquettes sont un échantillon de 12 séries : le site utilisera `data/*.json`.
- Les liens internes des maquettes (`Main.dc.html`, `Serie*.dc.html`…) deviennent `index.html`, `serie.html?id=…`, `stats.html`.
