# Bibliothèque BD d'Arnaud

Site perso pour gérer ma collection de BD, mes lectures et obtenir des recommandations.
Hébergé gratuitement sur GitHub Pages. Le projet est mené comme un vrai projet agile :
mockups, user stories en issues GitHub, sprints, pull requests et revues.

## Objectifs produit
- Voir ma collection par série : ce que j'ai, ce que j'ai lu, ce qui manque.
- Ajouter des BD lues mais pas achetées.
- Noter chaque **série** sur 10, avec un avis court.
- Recevoir des recommandations (veilles faites avec Claude).
- Consultation publique en lecture seule (moi, famille, un ami) ; la gestion passe par ce repo.

## Rôles
- **Arnaud** : Product Owner. Il priorise, donne son accord avant chaque ticket, pose les milestones, valide les mockups, et relit et fusionne la PR de la veille mensuelle.
- **Claude Code** : équipe de développement. Rédige les issues, code, ouvre les PR et les fusionne quand l'Action `verifier` est verte (OPT-10). Ne pose jamais de milestone seul. Pousse directement sur `main` les **demandes types** (ajout de BD, lecture, note, `regard`, `achat_arrete`, statut de reco…) qui ne touchent que `data/` ; tout le reste (développement, règles, documentation) passe par une PR que Claude fusionne lui-même (OPT-10, 2026-12-28), sauf la veille mensuelle, fusionnée par Arnaud (OPT-09, 2026-12-26, remplace OPT-06 et OPT-08).

## Organisation agile dans GitHub

| Notion | Dans GitHub |
|---|---|
| Ticket (US, bug…) | Issue, titre `<PRÉFIXE-NN> — titre` |
| Epic, type, priorité, estimation | Labels (voir ci-dessous) |
| Sprint | Milestone `Sprint N` (1 semaine) |
| Kanban | GitHub Project « Bibliothèque BD » : Backlog → Sprint → En cours → En revue → Fait |
| Développement | Une branche par issue (`us-04-page-serie`), une PR avec `Closes #N` |
| Historique | `docs/JOURNAL.md` (une ligne datée par ticket soldé, le plus récent en haut) |
| Rétro | `docs/retro.md` (garder / arrêter / essayer, à chaque fin de sprint) |
| Mockups | `docs/mockups/` (captures) + lien dans l'issue concernée |

**Règle n°1 : toute idée de développement passe d'abord par une issue** (skill
`bibliotheque-bd-user-story-first`). Les opérations courantes de gestion de la
collection (section « Demandes types ») n'en demandent pas.

### Labels

| Famille | Labels | Couleur |
|---|---|---|
| Type | `type:us`, `type:bug`, `type:inc`, `type:opt`, `type:data` | bleu `1d76db` |
| Epic | `epic:socle`, `epic:collection`, `epic:lecture`, `epic:notation`, `epic:veille`, `epic:reco` | violet `5319e7` |
| Priorité | `prio:must`, `prio:should`, `prio:could` | rouge `b60205` / orange `fbca04` / gris `c5def5` |
| Estimation | `pts:1`, `pts:2`, `pts:3`, `pts:5`, `pts:8` | vert `0e8a16` |
| Validation | `needs-validation` | jaune `fef2c0` |

Chaque issue porte exactement un label type, un epic, une priorité et une estimation.

### Definition of Done (à recopier dans `.github/pull_request_template.md`)
- [ ] Tous les critères d'acceptance de l'issue sont vérifiés
- [ ] Testé en local (`python3 -m http.server` puis http://localhost:8000)
- [ ] Aucune erreur dans la console du navigateur
- [ ] `python3 scripts/verifier_donnees.py` passe (0 erreur ; vérifié aussi par l'Action sur la PR)
- [ ] N incrémenté dans `?v=N` sur toutes les pages et dans `VERSION` de `sw.js` si `js/app.js` ou `css/style.css` a changé (même N partout : contrôlé par le script ; N plus grand que sur `main` : contrôlé par l'Action sur la PR)
- [ ] `docs/JOURNAL.md` mis à jour
- [ ] La description de la PR contient `Closes #N`

## Stack (volontairement simple)
- HTML + CSS + JavaScript vanilla, **sans build ni npm**.
- Données dans des fichiers JSON sous `data/`, lues par le site au chargement.
- Déploiement : GitHub Pages depuis la branche `main`, à la racine. Repo public.
- `main` est protégée (OPT-04, 2026-11-18) : une PR ne se fusionne que si l'Action `verifier` passe ; ni force-push ni suppression. Les administrateurs gardent le droit de pousser directement, réservé aux demandes types (OPT-09), et de contourner le contrôle en cas d'urgence.

## Structure
```
index.html          accueil : trois vues (étagère sur ordinateur, cartes sur téléphone, couvertures), filtres, recherche, tirage au sort (US-36)
serie.html          détail d'une série (?id=...)
bilan.html          bilan de l'année en BD (?annee=AAAA, US-21) : albums lus, séries commencées et finies, genres, meilleures notes
stats.html          tableau de bord : pile à lire, à paraître, à lire, puis à acheter (+ classiques et recos en option), notes, goûts (US-40)
reco.html           recommandations (data/reco.json), filtrables par statut
auteur.html         page d'un auteur (?nom=...) : ses séries et ses recos
css/style.css
js/app.js
sw.js               service worker (US-28) : site consultable hors ligne ; VERSION = N de ?v=N (contrôlé par le script)
manifest.webmanifest  site installable (US-28) ; icônes dans img/ (source : docs/mockups/source/icone.svg)
data/series.json    une entrée par série
data/albums.json    une entrée par album
data/reco.json      recommandations issues des veilles
data/couvertures.json  URL de la couverture de chaque série, généré
data/teintes.json   couleur des tranches de chaque série (US-36), éditée à la main
data/couvertures_manuelles.json  couvertures choisies à la main, prioritaires
data/couvertures_tomes.json  URL de la couverture de chaque tome (US-33), généré
data/couvertures_tomes_manuelles.json  couvertures de tomes choisies à la main, prioritaires
data/couvertures_tomes_absentes.json  EAN testés sans image sur Open Library (mémoire du script)
scripts/couvertures.py     surcharges manuelles + Open Library → couvertures des séries et des tomes
scripts/import_bubble.py   import unique de l'export Bubble (CSV)
scripts/setup_github.sh    création des labels, milestones et issues du Sprint 0
scripts/verifier_donnees.py  vérification de data/*.json (format, doublons, cohérence) et des ?v=N des pages
.github/workflows/verifier-donnees.yml  sur chaque PR : syntaxe du JavaScript (node --check), vérification des données, ?v=N augmenté si app.js ou style.css a changé
docs/JOURNAL.md  docs/retro.md
docs/mockups/       captures des maquettes (README) ; source/ : fichiers sources des maquettes et de l'icône
docs/veille/        comptes rendus des veilles (AAAA-MM-JJ.md, AAAA-MM.md pour la veille mensuelle)
docs/audit/         audits du code (2026-11-15.md)
import/export-bubble.csv  export Bubble d'origine (US-01), lu une seule fois par import_bubble.py
.claude/skills/ajout-bd/SKILL.md  procédure d'ajout de BD (EAN, couverture…)
.github/ISSUE_TEMPLATE/user-story.md
.github/pull_request_template.md
```

## Modèle de données

`data/series.json`
```json
{
  "id": "blacksad",
  "titre": "Blacksad",
  "auteurs": ["Juan Díaz Canales", "Juanjo Guarnido"],
  "editeur": "Dargaud",
  "categorie": "BD",
  "genres": ["polar", "animalier"],
  "statut": "en cours",
  "tomes_parus": 7,
  "suivie": true,
  "note": 10,
  "avis": "Des planches splendides et une histoire parfaite."
}
```
- `statut` : `en cours` | `terminée` | `abandonnée par moi`
- `tomes_parus` : renseigné à la main ou par une veille ; sert à calculer les manquants.
- `suivie` : `true` si je veux être alerté des nouveaux tomes.
- `note` : entier de 0 à 10, ou `null`.
- Sens de la note (règle DATA-03, 2026-11-14) : elle juge la série **dans son genre** (« pour quelqu'un qui aime ce genre de BD, ça vaut combien ? »), pas mon envie actuelle. Barème : 9-10 chef-d'œuvre du genre, je relis ; 7-8 très bon, je recommande à un amateur du genre ; 5-6 correct, sans plus ; ≤ 4 raté, même pour son public.
- `regard` (DATA-03, facultatif) : la série **ne guide pas les recommandations**, quelle que soit sa note. Valeurs : `classique` (patrimoine, acheté par fidélité : Astérix, Tintin), `jeunesse` (apprécié, mais pour enfants : Yakari, Cédric), `hors goût` (bien fait, pas mon style : Focu, Blueberry), `non suivi` (j'ai arrêté ou « sans plus » : Lucky Luke, Légende). Champ absent = la série reflète mes goûts actuels. Il se déduit de mon avis, et je valide la valeur. Indépendant de `suivie` : Astérix est `classique` et suivie ; 1629, terminée et non suivie, n'a pas de `regard` et guide les recos.
- `coup_de_coeur` (US-26, facultatif) : `true` si je l'ai désignée comme coup de cœur, **au cas par cas** (jamais déduit de la note). Champ absent sinon, jamais `false`. Claude me pose la question quand une série reçoit une note ≥ 8. Filtre « Coups de cœur » de l'accueil et badge cœur. Aucune au 2026-11-15.
- `achat_arrete` (US-32, facultatif) : `true` si je n'achète plus les tomes manquants de la série. Elle sort alors de la liste « À acheter » du tableau de bord (groupes « Mes séries » et « Classiques »), mais ses manquants restent affichés sur sa page série, avec la mention « Je n'achète plus cette série ». Champ absent sinon, jamais `false` (contrôlé par le script). Indépendant de `regard`, `suivie` et `statut`. Au 2026-11-30 : Gaston Lagaffe, Tintin, Tanguy et Laverdure (Charlier).
- `auteurs` (règle DATA-01, 2026-11-14) : scénaristes et dessinateurs principaux, **sans les coloristes** ni les auteurs du roman ou de la licence d'origine. Ordre : scénariste puis dessinateur. Séries reprises par plusieurs équipes : les **créateurs**, puis l'**équipe du dernier album paru** de la série principale numérotée (hors-séries et spin-offs exclus). Noms de plume tels que signés (`Hergé`, `Jijé`, `Fabcaro`). Au moins un auteur par série.
- `a_paraitre` (US-13, facultatif) : tomes **annoncés mais pas encore parus**, renseignés par la veille et affichés sur le tableau de bord et la page série.
  ```json
  "a_paraitre": [
    { "tome": 15, "titre": "Le secret du Scorpion", "date": "2026", "a_verifier": true, "sources": ["https://…"] }
  ]
  ```
  `tome` > `tomes_parus` ; `titre` ou `null` ; `date` au format `AAAA`, `AAAA-MM` ou `AAAA-MM-JJ`, ou `null` si inconnue ; `a_verifier` : `true` si la date vient d'une seule source ou d'une précommande ; au moins une source. Champ absent quand rien n'est annoncé (pas de liste vide).
- `genres` (règle DATA-02, 2026-11-14) : de 1 à 3 genres, du plus au moins marquant, choisis dans cette liste fermée : `aventure`, `fantasy`, `science-fiction`, `polar`, `thriller`, `historique`, `western`, `humour`, `jeunesse`, `espionnage`, `fantastique`, `animalier`, `guerre`, `aviation`, `shōnen`, `sport`, `documentaire`. Ajouter un genre demande l'accord du PO et la mise à jour de `GENRES` dans `scripts/verifier_donnees.py`.
- `categorie` : `BD`, `Manga` ou `Comics` (informatif, non lu par le site). `editeur` et `avis` : texte ou `null`.
- **Contrôles de saisie** (INC-02, 2026-12-26) : le script refuse un `ean` à la clé de contrôle fausse, un tome au-delà de `tomes_parus`, deux recos au même titre et un champ écrit deux fois dans la même entrée. « Aujourd'hui » s'entend à l'heure de Paris.
- **Champs connus** (INC-01, 2026-11-30) : le script de vérification refuse tout champ absent du modèle de données (`coup_de_cœur` au lieu de `coup_de_coeur`, `regards`…), dans `series.json`, `albums.json`, `reco.json` et `a_paraitre`, et signale les séries au même titre sous deux `id` et les albums au même EAN. Ajouter un champ au modèle = l'ajouter ici et dans `CHAMPS_…` de `scripts/verifier_donnees.py`.

`data/albums.json`
```json
{
  "serie_id": "blacksad",
  "tome": 1,
  "titre": "Quelque part entre les ombres",
  "ean": "9782205049657",
  "possede": true,
  "lu": true,
  "date_ajout": "2024-07-06"
}
```
- Lu sans être acheté : `possede: false, lu: true`.
- **Tome à acheter** (US-33, 2026-11-30) : `possede: false, lu: false, date_ajout: null`, gardé pour son EAN, son titre et sa couverture (liste « À acheter »). Tome forcément paru (≤ `tomes_parus`, contrôlé par le script). Quand je l'achète ou le lis, on met à jour cette entrée (`possede` / `lu`, `date_ajout`) au lieu d'en créer une.
- `date_ajout` (US-21, 2026-11-17 ; US-35, 2026-12-28) : date d'entrée dans ma vie de lecteur, la **première** des deux dates, achat ou lecture (je lis en gros quand j'achète : pas de champ `date_lecture` séparé), sauf pour un album acheté puis lu une année suivante. Format `AAAA`, `AAAA-MM` ou `AAAA-MM-JJ`, ou `null` si inconnue ; jamais dans le futur. Quand un album acheté est lu une **année suivante**, elle prend la date de lecture (acheté le 2026-12-24, lu en janvier 2027 → date de janvier 2027). On ne la change pas s'il est lu l'année de son achat, ni quand un album lu ailleurs est acheté. Sert au bilan de l'année (`bilan.html`) : un album lu compte dans l'année de sa date.
- Les manquants ne sont pas tous stockés : ce sont les tomes de 1 à `tomes_parus` absents de `albums.json` ou avec `possede: false` (tomes à acheter compris).

`data/couvertures.json` (US-12, US-15) : `{ "blacksad": "https://covers.openlibrary.org/b/isbn/9782205049657-M.jpg", … }`, généré par `python3 scripts/couvertures.py`, jamais édité à la main. Le site affiche l'URL telle quelle ; aucune image n'est stockée dans le repo.
- Sources, par ordre de priorité :
  1. `data/couvertures_manuelles.json` (`{ serie_id: url }`, édité à la main) : image choisie par Claude et validée par moi, de préférence sur [Open Library](https://openlibrary.org) (autre édition, `…/b/id/<n°>-M.jpg`) ou sur le site de l'éditeur (image de la fiche album, en taille moyenne). Open Library n'est pas interrogé pour ces séries.
  2. Open Library : le premier album (par numéro de tome) dont l'EAN a une image ([API Covers](https://openlibrary.org/dev/docs/api/covers)).
- Écartés (US-15) : scraping de la Fnac (interdit par ses conditions, anti-robots) et Google Books (clé d'API et attribution Google obligatoires).
- Série absente du fichier = visuel par défaut (initiales). 65 séries sur 65 au 2026-11-15 (38 Open Library, 27 manuelles).
- **Couleur des tranches** (US-36) : `data/teintes.json` (`{ "blacksad": "#33221E" }`), la couleur dominante de la couverture, en `#RRGGBB` majuscules (contrôlé par le script). Facultatif : une série absente prend une couleur de repli.
- **Look du site** : « L'étagère » (US-36 à US-39), charte dans `docs/mockups/README.md`.
- **Couverture de chaque tome** (US-33) : `data/couvertures_tomes.json` (`{ "undertaker": { "4": "https://…" } }`, clé = numéro du tome en texte), généré par le même script, jamais édité à la main. Sources : `data/couvertures_tomes_manuelles.json` (même format, édité à la main, prioritaire), puis Open Library par l'EAN de l'album. La couverture de série Open Library est celle du premier tome qui en a une. Sans image (ou hors ligne), le site affiche le numéro du tome sur la couleur de son statut. Pour les tomes à acheter sans image sur Open Library, Claude ajoute lui-même une couverture manuelle (fiche éditeur ou libraire), décision du PO du 2026-11-30.
- Le script ne redemande pas un EAN déjà trouvé, ni un EAN sans image testé il y a moins de 90 jours (`data/couvertures_tomes_absentes.json`, `--reessayer` pour forcer). Une requête toutes les 3,2 s : un premier lancement sur ~360 EAN prend une vingtaine de minutes, les suivants quelques secondes.
- Une image liée sur un site d'éditeur peut disparaître : le site réaffiche alors les initiales. Il suffit de remplacer l'URL dans `couvertures_manuelles.json` et de relancer le script.
- Open Library limite les requêtes par ISBN (environ 100 toutes les 5 minutes par adresse IP) : ne pas relancer le script en boucle.

`data/reco.json` (US-10) : une entrée par série recommandée, jamais une série déjà dans `series.json`.
```json
{
  "id": "long-john-silver",
  "titre": "Long John Silver",
  "auteurs": ["Xavier Dorison", "Mathieu Lauffray"],
  "editeur": "Dargaud",
  "tomes_parus": 4,
  "statut_serie": "terminée",
  "parution": "4 tomes, le dernier en novembre 2013",
  "pourquoi": "Justification à partir de mes notes et avis.",
  "series_liees": ["1629-ou-l-effrayante-histoire-des-naufrages-du-jakarta"],
  "sources": ["https://…"],
  "date_reco": "2026-11-14",
  "statut": "à découvrir"
}
```
- Une série que je lis ou ajoute à ma collection sort de `reco.json`.
- `series_liees` : `id` de mes séries (notées ≥ 8 de préférence) qui justifient la recommandation, **jamais une série avec `regard`** (contrôlé par le script).
- `sources` : au moins une URL qui confirme les tomes et les dates, toujours en `https://` (BUG-02, contrôlé par le script, comme les sources de `a_paraitre`).
- `titre`, `auteurs`, `editeur`, `tomes_parus` et `parution` sont obligatoires (BUG-02, contrôlés par le script).
- Une nouvelle demande de recommandations ajoute des entrées ; on ne supprime une reco qu'avec mon accord.
- `statut` (US-11) : `à découvrir` (par défaut à la création) | `intéressé` | `rejeté`. Une reco rejetée reste dans le fichier et s'affiche grisée sur la page Recommandations, filtrable par statut.
- Rejets temporaires (pour 6 mois, décision du PO) : W.E.S.T., Le Maître d'armes et Criminal, jusqu'au 2027-06-04. Passé cette date, me demander s'il faut les remettre `à découvrir`.

## Règles pour Claude
- Toujours répondre en français.
- Avant toute modification de `data/`, montrer ce qui change, lancer `python3 scripts/verifier_donnees.py`, puis commiter avec un message clair (ex. « Ajout Blacksad T8, lu, possédé »).
- Ne jamais supprimer d'album ou de série sans confirmation explicite.
- Les `id` de série sont en minuscules, sans accents, avec des tirets (`le-troisieme-testament`).
- Avant d'ajouter une série, vérifier qu'elle n'existe pas déjà sous un nom proche.
- Pour une veille ou une recommandation, citer la source et la date de sortie.
- Rester simple : pas de framework ni de dépendance sans me demander.
- En fin de sprint, proposer la démo (ce qui est en ligne) et une rétro de 3 lignes.

## Demandes types (gestion courante, sans issue)
- « J'ai acheté et lu Blacksad tome 8 » / « J'ai lu Undertaker 1 à 3 chez un ami » → **skill `ajout-bd`** (`.claude/skills/ajout-bd/SKILL.md`, OPT-03) : série créée si besoin, albums, EAN (BnF, libraires), titres, couverture (Claude ajoute lui-même une couverture manuelle si Open Library ne trouve rien, le PO corrige ensuite), note et avis, vérification, commit et push direct sur `main` (OPT-09). Testée le 2026-11-15 sur Les 5 Terres, Dead Train, Cyborgs et RIP.
- « Note Tyler Cross 9/10 : ambiance géniale » → mettre à jour la série.
  `note` : entier de 0 à 10 ; `avis` : le texte donné, avec une majuscule et un point final, sans le réécrire. Testé le 2026-11-14 sur Okko.
  Si l'avis indique un `regard` (« classique », « pour la jeunesse », « pas mon style », « j'ai arrêté »), le proposer et l'ajouter après mon accord.
  Si la note est ≥ 8 et que la série n'est pas déjà coup de cœur, me demander « Coup de cœur ? » et n'ajouter `coup_de_coeur` qu'après mon oui (US-26).
- **Push direct** (OPT-09) : une demande type qui ne touche que `data/` se commite et se pousse directement sur `main`, sans PR. Avant le push : `main` à jour et `python3 scripts/verifier_donnees.py` à 0 erreur, car l'Action `verifier` ne contrôle qu'après. Si elle échoue après le push, corriger aussitôt et prévenir le PO. Si l'environnement ne permet pas de pousser sur `main` (session cloud), passer par une PR que Claude fusionne une fois l'Action passée.
- Dès qu'un autre fichier que `data/` change (fonctionnalité, script, règle, documentation) : issue et PR, fusionnée par Claude (voir ci-dessous). La veille mensuelle reste en PR, fusionnée par le PO.
- **Fusion par Claude** (OPT-10, décision du PO du 2026-12-28) : Claude fusionne ses PR sans attendre le PO quand l'Action `verifier` est verte sur le dernier commit, que la branche n'est pas en conflit avec `main` et qu'aucun commentaire de relecture n'attend de réponse. Il prévient ensuite le PO avec le lien. Il ne contourne jamais la protection de `main`. L'accord du PO reste requis **avant** de lancer un ticket et pour valider une maquette. Exception : la PR de la veille mensuelle, ouverte par une routine automatique, reste fusionnée par le PO.
- « Retire Gaston des séries à acheter » → ajouter `achat_arrete: true` à la série (US-32) ; « Remets Gaston dans les séries à acheter » → retirer le champ.
- « Fais la veille des nouveautés » → pour chaque série `suivie`, chercher les tomes à paraître et mettre à jour `tomes_parus`.
- « Fais la veille mensuelle » → les trois veilles d'un coup et une PR (procédure « Veille mensuelle automatique », US-30).
- « Fais la veille des auteurs » → nouvelles séries des auteurs de mes séries notées ≥ 8 sans `regard` (procédure ci-dessous, US-29).
- « Long John Silver m'intéresse » / « Rejette De Cape et de Crocs » → mettre à jour `statut` dans `data/reco.json` (`intéressé` ou `rejeté`), sans supprimer l'entrée.
- « Recommande-moi 5 séries » → partir de mes séries notées ≥ 8 **sans `regard`** (auteurs, genres, ton de mes avis), proposer des séries que je n'ai pas, écrire le résultat dans `data/reco.json`.

## Procédure de veille (US-09)
Déclencheur : « Fais la veille des nouveautés ».
1. Lister les séries `suivie: true` de `data/series.json`.
2. Pour chacune, une recherche web : dernier tome paru (numéro, titre, date) et tomes annoncés. Sources à privilégier : éditeur, Bédéthèque, libraires.
3. Mettre à jour `tomes_parus` (tomes **déjà parus** seulement) et `statut` si la série est finie (alors `suivie: false`).
   Mettre à jour `a_paraitre` : ajouter les tomes annoncés (avec date, titre et source), et retirer ceux qui sont parus (ils passent dans `tomes_parus`). Le script de vérification signale les dates dépassées.
4. Écrire le compte rendu dans `docs/veille/AAAA-MM-JJ.md` : sorties à venir (série, tome, date, source), mises à jour, séries sans nouveauté. Une date issue d'une seule source ou d'une précommande est marquée « à vérifier ».
5. Montrer les changements au PO, puis commiter `data/series.json` et le compte rendu avec un message qui cite les principales sources.

## Veille des auteurs (US-29)
Déclencheur : « Fais la veille des auteurs », ou étape de la veille mensuelle (US-30).
1. **Auteurs suivis** : les `auteurs` des séries notées **≥ 8 sans `regard`**. Un auteur compte dès qu'une de ses séries remplit la condition, même s'il en a aussi une avec `regard`. Liste recalculée à chaque veille, jamais stockée.
2. Pour chacun (ou par équipe, quand plusieurs auteurs suivis signent les mêmes séries), une recherche web : séries et one-shots **parus ou annoncés depuis la veille des auteurs précédente** (la première fois : depuis le 2025-01-01). Sources : éditeur, Bédéthèque, libraires, presse BD.
3. Pour chaque nouveauté trouvée :
   - série déjà dans `series.json` ou `reco.json` → rien (la veille des nouveautés suit ses tomes) ;
   - nouvelle série avec au moins un tome **paru** → ajoutée à `reco.json` (`statut: à découvrir`, `series_liees` = la série notée de l'auteur, `pourquoi` qui cite l'auteur et ma note, sources et date de sortie) ;
   - annonce sans tome paru → citée dans le compte rendu seulement.
4. Section « Auteurs » du compte rendu `docs/veille/AAAA-MM-JJ.md` (ou `AAAA-MM.md` pour la veille mensuelle) : pour chaque auteur ou équipe, la nouveauté trouvée (titre, éditeur, date, source) ou « rien de nouveau ».
5. Montrer les changements au PO, lancer `python3 scripts/verifier_donnees.py`, commiter `data/reco.json` et le compte rendu.

## Veille mensuelle automatique (US-30)
Une routine Claude Code dans le cloud ([« Veille mensuelle BD »](https://claude.ai/code/routines/trig_014NivKh8GdMDSeii85XFFNt), modèle Sonnet, sans connecteur) se lance **le 1er de chaque mois à 8 h (heure de Paris)** sur ce repo. Elle suit cette section, à la lettre :
1. Partir de `main` à jour, créer la branche `veille-AAAA-MM`.
2. **À paraître** : procédure de veille (US-09) sur les séries `suivie: true`.
3. **Auteurs** : veille des auteurs (US-29), depuis la date de la veille des auteurs précédente (dernier compte rendu de `docs/veille/` qui a une section « Auteurs »).
4. **Recos** : ajouter **3 recos** à `data/reco.json` selon les règles de « Recommande-moi 5 séries » (séries notées ≥ 8 sans `regard`, jamais une série déjà dans `series.json` ou `reco.json`), en priorité parmi les nouveautés d'auteurs trouvées à l'étape 3 qui n'y sont pas encore ; chaque reco cite au moins une source `https://`.
5. Compte rendu `docs/veille/AAAA-MM.md` : sections « À paraître », « Mises à jour », « Auteurs », « Recos », « Sans nouveauté », chaque sortie avec sa date et sa source, « à vérifier » si une seule source.
6. `python3 scripts/verifier_donnees.py` doit donner 0 erreur. **Pas de ligne dans `docs/JOURNAL.md`** : le compte rendu `docs/veille/AAAA-MM.md` en tient lieu, et la PR ne touche que `data/series.json`, `data/reco.json` et ce compte rendu, pour ne pas entrer en conflit avec les autres PR (OPT-05).
7. Commit, push de la branche, PR vers `main` avec le résumé et les sources. **Ne jamais fusionner, ne jamais poser de milestone, ne jamais pousser sur `main`** : le PO relit et fusionne.

Si la PR de la routine est malgré tout en conflit avec `main` (une demande type a modifié la même série le même mois), l'Action ne se lance pas et la PR ne peut pas être fusionnée : fusionner `main` dans la branche `veille-AAAA-MM`, résoudre, pousser.

Lancer la veille à la main : bouton « Run now » de la routine sur https://claude.ai/code/routines, ou demander « Fais la veille mensuelle » à Claude dans ce repo (même procédure).

## Import Bubble (US-01)
- Source : `import/export-bubble.csv` (séparateur `;`, UTF-8 avec BOM, champs texte sur plusieurs lignes).
- 309 albums, 60 séries, tous possédés, 226 lus. 18 séries notées.
- Notes Bubble sur 5 → multiplier par 2. Prendre la note de série si elle existe, sinon la première note d'album trouvée dans la série.
- Nettoyer les espaces en fin de nom de série (`Goldorak `, `Lanfeust de Troy `).
- Saint Seiya : Time Odyssey tome 3 apparaît deux fois (standard + collector) : garder une seule ligne.
- 2 albums sans EAN (Tanguy et Laverdure) : garder avec `ean: null`.
- `tomes_parus` initialisé au plus grand numéro de tome possédé (à corriger par la veille).
- Script : `python3 scripts/import_bubble.py`. Il **écrase** `data/*.json` : ne plus le relancer une fois la collection modifiée à la main.
- Choix faits à l'import (2026-11-14) :
  - One-shots (album sans numéro de tome, 10 séries) : `tome: 1`, `statut: terminée`, `suivie: false`. Toutes les autres séries : `en cours`, `suivie: true`.
  - XIII « 13.1 » = The XIII Mystery - L'enquête → tome 13.
  - Saint Seiya T3 : on garde l'édition collector (EAN 9782505126799, porte l'avis).
  - `avis` : avis de série, sinon premier avis d'album. `auteurs` : union des auteurs des albums, du plus fréquent au moins fréquent. `editeur` : le plus fréquent.
  - `genres: []` (absent de l'export, à compléter). Catégorie Bubble « Mangas » → `Manga`.
  - Champs vides (titre d'album, date d'ajout) → `null`.

## Historique des sprints

Le backlog vit dans les issues GitHub et le [kanban](https://github.com/users/Arnotnt/projects/2) ; le détail de chaque ticket soldé est dans `docs/JOURNAL.md`, les rétros dans `docs/retro.md`.

| Sprint | Sprint Goal | Tickets | Pts |
|---|---|---|---|
| 0 | Mise en place : labels, milestones, templates, docs, maquettes | — | — |
| 1 | « Je vois ma collection en ligne et ce qui me manque » | US-01, US-02, US-03, US-04, US-05 | 15 |
| 2 | « Je suis ma collection et Claude me conseille » | US-06, US-07, US-08, US-09, US-10 | 15 |
| 3 | « Le site est complet et les données sont fiables » | OPT-01, DATA-01, DATA-02, US-13, US-11, US-12, OPT-02 | 18 |
| 4 | « Mes notes reflètent mes goûts d'aujourd'hui, et le site explique pourquoi une série ne guide pas mes recos » | DATA-03, US-14, US-15 | 6 |
| 5 | « Je trouve vite ce que je cherche, et je sais quoi acheter » | BUG-01, US-16, US-17, US-20, US-18, US-19, US-22 | 19 |
| 6 | « Mon tableau de bord me dit quoi acheter et quoi lire, et je montre mes coups de cœur » | US-25, US-26 (+ US-23, US-24 hors sprint) | 8 |
| 7 | « Mon site me suit en librairie, connaît mes lectures, et la veille tourne seule » | BUG-02, OPT-04, US-21, DATA-04, US-28, US-29, US-30 (+ US-27 livrée en avance ; OPT-05, OPT-06, US-32 après la clôture) | 24 |
| 8 | « Ma famille reconnaît en librairie les tomes à m'offrir, et le site est propre sous le capot » | US-33, INC-01, BUG-03, US-34, OPT-07 | 13 |

Capacité : la charge se calcule sur la capacité de Claude ; le goulot est la revue du PO (rétros des sprints 1 et 2).
