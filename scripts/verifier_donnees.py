#!/usr/bin/env python3
"""Vérifie la validité et la cohérence des fichiers data/*.json (OPT-01),
et le numéro de version des fichiers statiques dans les pages HTML (BUG-01).

Usage : python3 scripts/verifier_donnees.py [--comparer-a <réf git>]
  --comparer-a origin/main : en plus, si js/app.js ou css/style.css diffère de cette
  référence, le N de ?v=N doit avoir augmenté (OPT-04, utilisé par l'Action sur les PR).
Code de sortie 0 si tout est bon, 1 s'il y a au moins une erreur.
Les avertissements sont affichés mais ne font pas échouer le script.
Python standard uniquement, sans dépendance.
"""

import datetime
import difflib
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

try:
    from zoneinfo import ZoneInfo
    PARIS = ZoneInfo("Europe/Paris")
except Exception:  # fuseaux horaires absents de la machine : heure locale
    PARIS = None

RACINE = Path(__file__).resolve().parent.parent
DATA = RACINE / "data"

FORMAT_ID = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
STATUTS_SERIE = {"en cours", "terminée", "abandonnée par moi"}
STATUTS_RECO = {"en cours", "terminée"}
STATUTS_AVIS_RECO = {"à découvrir", "intéressé", "rejeté"}
# Liste fermée des genres (DATA-02), à garder identique à CLAUDE.md.
GENRES = {
    "aventure", "fantasy", "science-fiction", "polar", "thriller", "historique",
    "western", "humour", "jeunesse", "espionnage", "fantastique", "animalier",
    "guerre", "aviation", "shōnen", "sport", "documentaire",
}
# Valeurs du champ facultatif `regard` (DATA-03) : la série ne guide pas les recos.
REGARDS = {"classique", "jeunesse", "hors goût", "non suivi"}
CATEGORIES = {"BD", "Manga", "Comics"}

# INC-01 : champs connus de chaque fichier. Un champ inconnu (faute de frappe sur un champ
# facultatif, comme « coup_de_cœur ») serait ignoré en silence par le site : c'est une erreur.
# Ajouter un champ au modèle de données = l'ajouter ici et dans CLAUDE.md.
CHAMPS_SERIE = {"id", "titre", "auteurs", "editeur", "categorie", "genres", "statut", "tomes_parus",
                "suivie", "note", "avis", "regard", "coup_de_coeur", "a_paraitre", "achat_arrete"}
CHAMPS_ALBUM = {"serie_id", "tome", "titre", "ean", "possede", "lu", "date_ajout"}
CHAMPS_RECO = {"id", "titre", "auteurs", "editeur", "tomes_parus", "statut_serie", "parution",
               "pourquoi", "series_liees", "sources", "date_reco", "statut"}
CHAMPS_A_PARAITRE = {"tome", "titre", "date", "a_verifier", "sources"}
FORMAT_DATE_JOUR = re.compile(r"^\d{4}-\d{2}-\d{2}$")

erreurs = []
avertissements = []


def erreur(fichier, message):
    erreurs.append(f"{fichier} : {message}")


def avertir(fichier, message):
    avertissements.append(f"{fichier} : {message}")


def normaliser(texte):
    """Minuscules, sans accents ni ponctuation : pour comparer des titres (texte attendu, sinon « »)."""
    texte = unicodedata.normalize("NFD", texte if isinstance(texte, str) else "")
    texte = "".join(c for c in texte if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", texte.lower()).strip()


def est_parmi(valeur, valeurs):
    """`valeur in valeurs` sans planter sur une valeur non hachable (liste, objet) : INC-01."""
    return isinstance(valeur, (str, int, float, bool)) and valeur in valeurs


def texte_ou_null(valeur):
    return valeur is None or (isinstance(valeur, str) and bool(valeur.strip()))


def verifier_champs(fichier, libelle, objet, connus):
    """INC-01 : signale les champs inconnus, avec le champ connu le plus proche s'il y en a un."""
    for champ in objet:
        if champ not in connus:
            proche = difflib.get_close_matches(normaliser(champ).replace(" ", "_"), sorted(connus), n=1, cutoff=0.6)
            erreur(fichier, f"{libelle} : champ inconnu « {champ} »" + (f" (vouliez-vous dire « {proche[0]} » ?)" if proche else ""))


# INC-01 : entrée en cours de vérification, pour qu'une donnée de type inattendu donne un
# message lisible (fichier et entrée) au lieu d'une trace Python.
entree_courante = {"fichier": "", "libelle": ""}


def suivre(fichier, libelle):
    entree_courante["fichier"], entree_courante["libelle"] = fichier, libelle


def est_entier(valeur):
    return isinstance(valeur, int) and not isinstance(valeur, bool)


def est_liste_de_textes(valeur):
    return isinstance(valeur, list) and all(isinstance(v, str) and v.strip() for v in valeur)


def aujourd_hui():
    """Date du jour à Paris, même quand le script tourne en UTC (Action, session cloud) : INC-02."""
    return datetime.datetime.now(PARIS).date()


def cle_ean_valide(ean):
    """Clé de contrôle d'un EAN-13 ou d'un ISBN-10 (INC-02)."""
    chiffres = [int(c) for c in ean]
    if len(chiffres) == 13:
        return sum(c * (3 if i % 2 else 1) for i, c in enumerate(chiffres)) % 10 == 0
    return sum(c * (10 - i) for i, c in enumerate(chiffres)) % 11 == 0


def lire_json(nom, texte):
    """json.loads qui signale un champ écrit deux fois dans le même objet : Python ne garderait
    que le dernier, en silence (INC-02)."""
    def objet(paires):
        resultat = dict(paires)
        if len(resultat) != len(paires):
            champs = [c for c, _ in paires]
            doubles = sorted({c for c in champs if champs.count(c) > 1})
            ou = resultat.get("id") or resultat.get("serie_id")
            if ou and "tome" in resultat:
                ou = f"{ou} T{resultat['tome']}"
            erreur(nom, (f"« {ou} » : " if ou else "") + f"champ en double : {', '.join(doubles)}")
        return resultat
    return json.loads(texte, object_pairs_hook=objet)


def charger(nom):
    chemin = DATA / nom
    try:
        with open(chemin, encoding="utf-8") as f:
            contenu = lire_json(nom, f.read())
    except FileNotFoundError:
        erreur(nom, "fichier introuvable")
        return None
    except json.JSONDecodeError as e:
        erreur(nom, f"JSON invalide (ligne {e.lineno}, colonne {e.colno}) : {e.msg}")
        return None
    if not isinstance(contenu, list):
        erreur(nom, "le contenu doit être une liste")
        return None
    return contenu


def verifier_id(fichier, ident, deja_vus, libelle):
    if not isinstance(ident, str) or not FORMAT_ID.match(ident):
        erreur(fichier, f"{libelle} : id « {ident} » invalide (minuscules, sans accents, tirets)")
        return
    if ident in deja_vus:
        erreur(fichier, f"{libelle} : id « {ident} » en double")
    deja_vus.add(ident)


FORMAT_DATE_PARTIELLE = re.compile(r"^\d{4}(-\d{2}(-\d{2})?)?$")


def date_partielle_valide(date):
    """« AAAA », « AAAA-MM » ou « AAAA-MM-JJ », avec un mois de 01 à 12 et un jour qui existe (BUG-02)."""
    if not (isinstance(date, str) and FORMAT_DATE_PARTIELLE.match(date)):
        return False
    morceaux = [int(x) for x in date.split("-")]
    try:
        datetime.date(morceaux[0], morceaux[1] if len(morceaux) > 1 else 1, morceaux[2] if len(morceaux) > 2 else 1)
    except ValueError:
        return False
    return True


def est_liste_d_urls(valeur):
    """Liste non vide d'adresses https:// (sources des recos et des tomes annoncés, BUG-02)."""
    return (isinstance(valeur, list) and bool(valeur)
            and all(isinstance(v, str) and re.fullmatch(r"https://\S+", v) for v in valeur))


def fin_de_periode(date):
    """Dernier jour couvert par une date partielle : « 2026 » → 31/12/2026, « 2026-03 » → 31/03/2026."""
    morceaux = [int(x) for x in date.split("-")]
    if len(morceaux) == 3:
        return datetime.date(*morceaux)
    if len(morceaux) == 2:
        annee, mois = morceaux
        return datetime.date(annee + mois // 12, mois % 12 + 1, 1) - datetime.timedelta(days=1)
    return datetime.date(morceaux[0], 12, 31)


def debut_de_periode(date):
    """Premier jour couvert par une date partielle : « 2026 » → 01/01/2026."""
    morceaux = [int(x) for x in date.split("-")] + [1, 1]
    return datetime.date(*morceaux[:3])


def verifier_a_paraitre(f, libelle, s):
    """Tomes annoncés (US-13) : liste de {tome, titre, date, a_verifier, sources}."""
    annonces = s["a_paraitre"]
    if not isinstance(annonces, list) or not annonces:
        erreur(f, f"{libelle} : a_paraitre doit être une liste non vide (ou absent)")
        return
    tp = s.get("tomes_parus")
    vus = set()
    for a in annonces:
        if not isinstance(a, dict):
            erreur(f, f"{libelle} : chaque entrée de a_paraitre doit être un objet")
            continue
        tome = a.get("tome")
        lib = f"{libelle} T{tome} à paraître"
        verifier_champs(f, lib, a, CHAMPS_A_PARAITRE)
        if not (est_entier(tome) and tome >= 1):
            erreur(f, f"{lib} : tome doit être un entier ≥ 1")
        elif tome in vus:
            erreur(f, f"{lib} : annoncé deux fois")
        elif est_entier(tp) and tome <= tp:
            erreur(f, f"{lib} : déjà compté dans tomes_parus ({tp}), à retirer de a_paraitre")
        vus.add(tome)
        if a.get("titre") is not None and not (isinstance(a["titre"], str) and a["titre"].strip()):
            erreur(f, f"{lib} : titre doit être un texte ou null")
        date = a.get("date")
        if date is not None:
            if not date_partielle_valide(date):
                erreur(f, f"{lib} : date « {date} » invalide (AAAA, AAAA-MM, AAAA-MM-JJ ou null, mois de 01 à 12)")
            elif fin_de_periode(date) < aujourd_hui():
                avertir(f, f"{lib} : date {date} dépassée, à vérifier lors de la prochaine veille")
        if not isinstance(a.get("a_verifier"), bool):
            erreur(f, f"{lib} : a_verifier doit valoir true ou false")
        if not est_liste_d_urls(a.get("sources")):
            erreur(f, f"{lib} : au moins une source est obligatoire, chacune en https://")


def verifier_series(series):
    f = "series.json"
    ids = set()
    titres = {}
    for i, s in enumerate(series):
        if not isinstance(s, dict):
            erreur(f, f"entrée n°{i + 1} : doit être un objet")
            continue
        libelle = f"série « {s.get('id', f'n°{i + 1}')} »"
        suivre(f, libelle)
        verifier_champs(f, libelle, s, CHAMPS_SERIE)
        verifier_id(f, s.get("id"), ids, libelle)
        if not isinstance(s.get("titre"), str) or not s["titre"].strip():
            erreur(f, f"{libelle} : titre manquant (texte non vide)")
        else:
            cle = normaliser(s["titre"])
            if cle in titres:
                erreur(f, f"{libelle} : même titre que la série « {titres[cle]} » (série en double sous un autre id ?)")
            titres.setdefault(cle, s.get("id"))
        if not texte_ou_null(s.get("editeur")):
            erreur(f, f"{libelle} : editeur doit être un texte ou null")
        if not texte_ou_null(s.get("avis")):
            erreur(f, f"{libelle} : avis doit être un texte ou null")
        if "categorie" in s and not est_parmi(s["categorie"], CATEGORIES):
            erreur(f, f"{libelle} : categorie « {s['categorie']} » non autorisée ({', '.join(sorted(CATEGORIES))})")
        if not est_liste_de_textes(s.get("auteurs", None)):
            erreur(f, f"{libelle} : auteurs doit être une liste de noms")
        elif not s["auteurs"]:
            erreur(f, f"{libelle} : au moins un auteur est obligatoire")
        genres = s.get("genres", None)
        if not est_liste_de_textes(genres):
            erreur(f, f"{libelle} : genres doit être une liste de textes")
        else:
            if not 1 <= len(genres) <= 3:
                erreur(f, f"{libelle} : {len(genres)} genre(s), il en faut de 1 à 3")
            if len(set(genres)) != len(genres):
                erreur(f, f"{libelle} : genre en double")
            for g in genres:
                if not est_parmi(g, GENRES):
                    erreur(f, f"{libelle} : genre « {g} » hors de la liste autorisée (voir CLAUDE.md)")
        if not est_parmi(s.get("statut"), STATUTS_SERIE):
            erreur(f, f"{libelle} : statut « {s.get('statut')} » non autorisé ({', '.join(sorted(STATUTS_SERIE))})")
        tp = s.get("tomes_parus")
        if not (est_entier(tp) and tp >= 1):
            erreur(f, f"{libelle} : tomes_parus doit être un entier ≥ 1")
        if not isinstance(s.get("suivie"), bool):
            erreur(f, f"{libelle} : suivie doit valoir true ou false")
        note = s.get("note")
        if note is not None and not (est_entier(note) and 0 <= note <= 10):
            erreur(f, f"{libelle} : note « {note} » invalide (entier de 0 à 10, ou null)")
        if "regard" in s and not est_parmi(s["regard"], REGARDS):
            erreur(f, f"{libelle} : regard « {s['regard']} » non autorisé ({', '.join(sorted(REGARDS))}), "
                      "ou champ absent si la série reflète mes goûts actuels")
        # US-26 : coup de cœur donné au cas par cas par Arnaud ; champ absent sinon, jamais false.
        if "coup_de_coeur" in s and s["coup_de_coeur"] is not True:
            erreur(f, f"{libelle} : coup_de_coeur doit valoir true, ou champ absent")
        # US-32 : série retirée de la liste « À acheter » ; champ absent sinon, jamais false.
        if "achat_arrete" in s and s["achat_arrete"] is not True:
            erreur(f, f"{libelle} : achat_arrete doit valoir true, ou champ absent")
        if "a_paraitre" in s:
            verifier_a_paraitre(f, libelle, s)
        if s.get("suivie") is True and s.get("statut") != "en cours":
            avertir(f, f"{libelle} : suivie alors que la série est « {s.get('statut')} »")
    return {s["id"]: s for s in series if isinstance(s, dict) and isinstance(s.get("id"), str)}


def verifier_albums(albums, series_par_id):
    f = "albums.json"
    couples = set()
    max_tome = {}
    eans = {}
    for i, a in enumerate(albums):
        if not isinstance(a, dict):
            erreur(f, f"entrée n°{i + 1} : doit être un objet")
            continue
        sid, tome = a.get("serie_id"), a.get("tome")
        libelle = f"album {sid} T{tome}"
        suivre(f, libelle)
        verifier_champs(f, libelle, a, CHAMPS_ALBUM)
        if not isinstance(sid, str):
            erreur(f, f"{libelle} : serie_id doit être un texte (id de la série)")
            sid = None
        elif sid not in series_par_id:
            erreur(f, f"{libelle} : serie_id « {sid} » absent de series.json")
        if not texte_ou_null(a.get("titre")):
            erreur(f, f"{libelle} : titre doit être un texte ou null")
        if sid is None:
            pass
        elif not (est_entier(tome) and tome >= 1):
            erreur(f, f"{libelle} : tome doit être un entier ≥ 1")
        elif (sid, tome) in couples:
            erreur(f, f"{libelle} : en double")
        else:
            couples.add((sid, tome))
            max_tome[sid] = max(max_tome.get(sid, 0), tome)
        for champ in ("possede", "lu"):
            if not isinstance(a.get(champ), bool):
                erreur(f, f"{libelle} : {champ} doit valoir true ou false")
        # US-33 : ni possédé ni lu = « tome à acheter », gardé pour son EAN, son titre et sa
        # couverture. Il doit être paru et n'entre pas dans ma vie de lecteur (pas de date).
        if a.get("possede") is False and a.get("lu") is False:
            tp = series_par_id.get(sid, {}).get("tomes_parus") if isinstance(series_par_id.get(sid), dict) else None
            if est_entier(tome) and est_entier(tp) and tome > tp:
                erreur(f, f"{libelle} : tome à acheter non paru (tomes_parus vaut {tp})")
            if a.get("date_ajout") is not None:
                erreur(f, f"{libelle} : tome à acheter avec une date_ajout (null attendu tant qu'il n'est ni acheté ni lu)")
        ean = a.get("ean")
        if ean is not None and not (isinstance(ean, str) and re.fullmatch(r"\d{10}|\d{13}", ean)):
            erreur(f, f"{libelle} : ean « {ean} » invalide (10 ou 13 chiffres, ou null)")
        elif isinstance(ean, str):
            if not cle_ean_valide(ean):
                erreur(f, f"{libelle} : ean {ean} faux (clé de contrôle), un chiffre est mal saisi")
            if ean in eans:
                erreur(f, f"{libelle} : ean {ean} déjà utilisé par l'album {eans[ean]}")
            eans.setdefault(ean, f"{sid} T{tome}")
        # US-21 : date d'entrée dans ma vie de lecteur (première des deux : achat ou lecture),
        # à l'année, au mois ou au jour. US-35 : date de lecture si l'album acheté est lu une année suivante.
        date = a.get("date_ajout")
        if date is not None:
            if not date_partielle_valide(date):
                erreur(f, f"{libelle} : date_ajout « {date} » invalide (AAAA, AAAA-MM, AAAA-MM-JJ ou null)")
            elif debut_de_periode(date) > aujourd_hui():
                erreur(f, f"{libelle} : date_ajout « {date} » dans le futur")
    for sid, tome in max_tome.items():
        tp = series_par_id[sid].get("tomes_parus") if sid in series_par_id else None
        if est_entier(tp) and tome > tp:
            # INC-02 : erreur et non avertissement, les demandes types ne sont plus relues (OPT-09).
            erreur(f, f"série « {sid} » : tome {tome} présent alors que tomes_parus vaut {tp}")


def verifier_reco(recos, series_par_id):
    f = "reco.json"
    ids = set()
    titres_recos = {}
    titres_series = {normaliser(s.get("titre")): sid for sid, s in series_par_id.items()}
    for i, r in enumerate(recos):
        if not isinstance(r, dict):
            erreur(f, f"entrée n°{i + 1} : doit être un objet")
            continue
        rid = r.get("id")
        libelle = f"reco « {rid} »"
        suivre(f, libelle)
        verifier_champs(f, libelle, r, CHAMPS_RECO)
        verifier_id(f, rid, ids, libelle)
        if est_parmi(rid, series_par_id):
            erreur(f, f"{libelle} : déjà dans series.json (lue ou possédée), à retirer des recos")
        elif normaliser(r.get("titre")) in titres_series:
            erreur(f, f"{libelle} : même titre que la série « {titres_series[normaliser(r.get('titre'))]} » de series.json")
        cle = normaliser(r.get("titre"))
        if cle and cle in titres_recos:
            erreur(f, f"{libelle} : même titre que la reco « {titres_recos[cle]} »")
        titres_recos.setdefault(cle, rid)
        # BUG-02 : champs affichés par le site (reco.html, tableau de bord, page auteur).
        for champ in ("titre", "editeur", "parution"):
            if not isinstance(r.get(champ), str) or not r[champ].strip():
                erreur(f, f"{libelle} : {champ} manquant (texte non vide)")
        if not est_liste_de_textes(r.get("auteurs")) or not r["auteurs"]:
            erreur(f, f"{libelle} : auteurs doit être une liste non vide de noms")
        if not (est_entier(r.get("tomes_parus")) and r["tomes_parus"] >= 1):
            erreur(f, f"{libelle} : tomes_parus doit être un entier ≥ 1")
        if not isinstance(r.get("pourquoi"), str) or not r["pourquoi"].strip():
            erreur(f, f"{libelle} : justification (pourquoi) manquante")
        if not est_liste_d_urls(r.get("sources")):
            erreur(f, f"{libelle} : au moins une source est obligatoire, chacune en https://")
        if not est_parmi(r.get("statut_serie"), STATUTS_RECO):
            erreur(f, f"{libelle} : statut_serie « {r.get('statut_serie')} » non autorisé")
        if not est_parmi(r.get("statut"), STATUTS_AVIS_RECO):
            erreur(f, f"{libelle} : statut « {r.get('statut')} » non autorisé ({', '.join(sorted(STATUTS_AVIS_RECO))})")
        liees = r.get("series_liees")
        if not est_liste_de_textes(liees):
            erreur(f, f"{libelle} : series_liees doit être une liste d'id")
        else:
            for sid in liees:
                if sid not in series_par_id:
                    erreur(f, f"{libelle} : series_liees « {sid} » absent de series.json")
                elif "regard" in series_par_id[sid]:
                    erreur(f, f"{libelle} : series_liees « {sid} » a un regard "
                              f"« {series_par_id[sid]['regard']} », elle ne peut pas justifier une reco")
        # INC-01 : format vérifié avant fromisoformat, qui accepte aussi « 20261115 » en Python 3.11+.
        date = r.get("date_reco")
        try:
            if not (isinstance(date, str) and FORMAT_DATE_JOUR.match(date)):
                raise ValueError
            datetime.date.fromisoformat(date)
        except ValueError:
            erreur(f, f"{libelle} : date_reco « {date} » invalide (AAAA-MM-JJ)")


def verifier_fichier_couvertures(f, series_par_id):
    """{ serie_id: URL https d'une image } : couvertures.json (généré) ou couvertures_manuelles.json."""
    chemin = DATA / f
    if not chemin.exists():
        return
    try:
        couvertures = lire_json(f, chemin.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        erreur(f, f"JSON invalide (ligne {e.lineno}, colonne {e.colno}) : {e.msg}")
        return
    if not isinstance(couvertures, dict):
        erreur(f, "le contenu doit être un objet { serie_id: url }")
        return
    for sid, url in couvertures.items():
        if sid not in series_par_id:
            erreur(f, f"« {sid} » absent de series.json")
        if not isinstance(url, str) or not re.fullmatch(r"https://\S+", url):
            erreur(f, f"« {sid} » : URL « {url} » invalide (https:// attendu)")


def verifier_teintes(series_par_id):
    """US-36 : { serie_id: "#RRGGBB" }, couleur des tranches sur l'étagère (facultatif par série)."""
    f = "teintes.json"
    if not (DATA / f).exists():
        return
    try:
        teintes = lire_json(f, (DATA / f).read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        erreur(f, f"JSON invalide (ligne {e.lineno}, colonne {e.colno}) : {e.msg}")
        return
    if not isinstance(teintes, dict):
        erreur(f, "le contenu doit être un objet { serie_id: couleur }")
        return
    for sid, teinte in teintes.items():
        if sid not in series_par_id:
            erreur(f, f"« {sid} » absent de series.json")
        if not isinstance(teinte, str) or not re.fullmatch(r"#[0-9A-Fa-f]{6}", teinte):
            erreur(f, f"« {sid} » : couleur « {teinte} » invalide (#RRGGBB attendu)")


def verifier_couvertures(series_par_id, albums):
    """US-12, US-15 : surcharges manuelles et fichier généré, cohérents entre eux."""
    verifier_fichier_couvertures("couvertures_manuelles.json", series_par_id)
    verifier_fichier_couvertures("couvertures.json", series_par_id)
    try:
        manuelles = json.loads((DATA / "couvertures_manuelles.json").read_text(encoding="utf-8"))
        generees = json.loads((DATA / "couvertures.json").read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return
    if isinstance(manuelles, dict) and isinstance(generees, dict):
        for sid, url in manuelles.items():
            if generees.get(sid) != url:
                erreur("couvertures.json", f"« {sid} » : surcharge manuelle non reprise (relancer scripts/couvertures.py)")
    eans = {(a.get("serie_id"), a.get("ean")) for a in albums
            if isinstance(a, dict) and isinstance(a.get("serie_id"), str) and isinstance(a.get("ean"), str)}
    if isinstance(generees, dict):
        for sid, url in generees.items():
            m = re.fullmatch(r"https://covers\.openlibrary\.org/b/isbn/(\d{13})-M\.jpg", str(url))
            if m and (sid, m.group(1)) not in eans:
                erreur("couvertures.json", f"« {sid} » : EAN {m.group(1)} ne correspond à aucun album de la série (relancer scripts/couvertures.py)")


def charger_couvertures_tomes(f, series_par_id):
    """US-33 : { serie_id: { "tome": URL https } }, généré ou manuel. Renvoie le contenu s'il est valide."""
    chemin = DATA / f
    if not chemin.exists():
        return None
    try:
        contenu = lire_json(f, chemin.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        erreur(f, f"JSON invalide (ligne {e.lineno}, colonne {e.colno}) : {e.msg}")
        return None
    if not isinstance(contenu, dict):
        erreur(f, "le contenu doit être un objet { serie_id: { tome: url } }")
        return None
    for sid, tomes in contenu.items():
        if sid not in series_par_id:
            erreur(f, f"« {sid} » absent de series.json")
        if not isinstance(tomes, dict):
            erreur(f, f"« {sid} » : objet {{ tome: url }} attendu")
            continue
        tp = series_par_id.get(sid, {}).get("tomes_parus") if isinstance(series_par_id.get(sid), dict) else None
        for tome, url in tomes.items():
            if not re.fullmatch(r"[1-9]\d*", str(tome)):
                erreur(f, f"« {sid} » : tome « {tome} » invalide (entier ≥ 1 en texte, ex. \"3\")")
            elif est_entier(tp) and int(tome) > tp:
                erreur(f, f"« {sid} » T{tome} : tome non paru (tomes_parus vaut {tp})")
            if not isinstance(url, str) or not re.fullmatch(r"https://\S+", url):
                erreur(f, f"« {sid} » T{tome} : URL « {url} » invalide (https:// attendu)")
    return contenu


def verifier_couvertures_tomes(series_par_id, albums):
    """US-33 : couvertures par tome, surcharges manuelles reprises et EAN Open Library cohérents."""
    manuelles = charger_couvertures_tomes("couvertures_tomes_manuelles.json", series_par_id) or {}
    generees = charger_couvertures_tomes("couvertures_tomes.json", series_par_id)
    if generees is None:
        return
    for sid, tomes in manuelles.items():
        for tome, url in (tomes.items() if isinstance(tomes, dict) else []):
            if (generees.get(sid) or {}).get(tome) != url:
                erreur("couvertures_tomes.json", f"« {sid} » T{tome} : surcharge manuelle non reprise (relancer scripts/couvertures.py)")
    eans = {(a.get("serie_id"), str(a.get("tome")), a.get("ean")) for a in albums
            if isinstance(a, dict) and isinstance(a.get("serie_id"), str) and isinstance(a.get("ean"), str)}
    for sid, tomes in generees.items():
        for tome, url in (tomes.items() if isinstance(tomes, dict) else []):
            m = re.fullmatch(r"https://covers\.openlibrary\.org/b/isbn/(\d{13})-M\.jpg", str(url))
            if m and (sid, tome, m.group(1)) not in eans:
                erreur("couvertures_tomes.json", f"« {sid} » T{tome} : EAN {m.group(1)} ne correspond pas à l'album (relancer scripts/couvertures.py)")


# BUG-01 : chaque page référence css/style.css?v=N et js/app.js?v=N, avec le même N
# partout. On incrémente N quand l'un des deux fichiers change, pour que les
# navigateurs ne gardent pas l'ancienne version en cache après un déploiement.
FICHIERS_VERSIONNES = ("css/style.css", "js/app.js")


def verifier_versions_statiques():
    versions = {}
    for page in sorted(RACINE.glob("*.html")):
        texte = page.read_text(encoding="utf-8")
        for fichier in FICHIERS_VERSIONNES:
            motif = re.compile(r'(?:href|src)="' + re.escape(fichier) + r'(\?v=(\d+))?"')
            trouves = motif.findall(texte)
            if not trouves:
                erreur(page.name, f"ne référence pas {fichier}")
            for avec_version, n in trouves:
                if not avec_version:
                    erreur(page.name, f"{fichier} sans numéro de version (attendu {fichier}?v=N)")
                else:
                    versions.setdefault(int(n), []).append(f"{page.name} ({fichier})")
    if len(versions) > 1:
        detail = " ; ".join(f"v={n} : {', '.join(refs)}" for n, refs in sorted(versions.items()))
        erreur("pages HTML", f"numéros de version différents pour css/style.css et js/app.js — {detail}")
    return max(versions) if versions else None


def verifier_service_worker(version):
    """US-28 : sw.js garde en cache la même version que les pages, et toutes les pages."""
    sw = RACINE / "sw.js"
    if not sw.exists():
        return
    texte = sw.read_text(encoding="utf-8")
    m = re.search(r"const VERSION = (\d+);", texte)
    if not m:
        erreur("sw.js", "constante VERSION introuvable")
    elif version is not None and int(m.group(1)) != version:
        erreur("sw.js", f"VERSION = {m.group(1)} alors que les pages sont en ?v={version} : mettre {version}")
    m = re.search(r"const PAGES = \[([^\]]*)\]", texte)
    listees = set(re.findall(r"'([^']+\.html)'", m.group(1))) if m else set()
    for page in sorted(RACINE.glob("*.html")):
        if page.name not in listees:
            erreur("sw.js", f"{page.name} absente de PAGES : elle ne serait pas disponible hors ligne")


def version_dans(texte):
    m = re.search(r'js/app\.js\?v=(\d+)"', texte)
    return int(m.group(1)) if m else None


def verifier_increment_version(reference, version):
    """OPT-04 : fichier versionné modifié par rapport à `reference` ⇒ N doit avoir augmenté."""
    def git(*args):
        return subprocess.run(["git", *args], cwd=RACINE, capture_output=True, text=True)
    if git("rev-parse", "--verify", "--quiet", reference).returncode != 0:
        erreur("version", f"référence git « {reference} » introuvable (checkout avec fetch-depth: 0 ?)")
        return
    modifies = [f for f in FICHIERS_VERSIONNES if git("diff", "--quiet", reference, "--", f).returncode != 0]
    if not modifies:
        return
    ancienne = git("show", f"{reference}:index.html")
    v_ref = version_dans(ancienne.stdout) if ancienne.returncode == 0 else None
    if v_ref is not None and (version is None or version <= v_ref):
        erreur("pages HTML", f"{', '.join(modifies)} modifié(s) par rapport à {reference} mais ?v={version} "
                             f"n'a pas augmenté (v={v_ref} sur {reference}) : passer à v={v_ref + 1}")


def proteger(fichier, verification, *args):
    """INC-01 : une valeur de type inattendu non prévue par les contrôles ne doit pas finir en
    trace Python. On signale le fichier et la dernière entrée examinée, et on continue."""
    suivre(fichier, "")
    try:
        return verification(*args)
    except (TypeError, AttributeError, KeyError, ValueError) as e:
        ou = entree_courante["libelle"] if entree_courante["fichier"] == fichier and entree_courante["libelle"] else "contenu"
        erreur(fichier, f"{ou} : valeur de type inattendu, vérification interrompue pour ce fichier ({type(e).__name__} : {e})")
        return None


def main():
    reference = None
    if "--comparer-a" in sys.argv:
        i = sys.argv.index("--comparer-a")
        reference = sys.argv[i + 1] if i + 1 < len(sys.argv) else None
        if not reference:
            print("❌ --comparer-a attend une référence git (ex. origin/main)")
            return 1
    series = charger("series.json")
    albums = charger("albums.json")
    recos = charger("reco.json")

    series_par_id = proteger("series.json", verifier_series, series) or {} if series is not None else {}
    if albums is not None and series is not None:
        proteger("albums.json", verifier_albums, albums, series_par_id)
    if recos is not None and series is not None:
        proteger("reco.json", verifier_reco, recos, series_par_id)
    if albums is not None and series is not None:
        verifier_couvertures(series_par_id, albums)
        verifier_teintes(series_par_id)
        verifier_couvertures_tomes(series_par_id, albums)
    version = verifier_versions_statiques()
    verifier_service_worker(version)
    if reference:
        verifier_increment_version(reference, version)

    for a in avertissements:
        print(f"⚠️  {a}")
    for e in erreurs:
        print(f"❌ {e}")
    resume = (f"{len(series or [])} séries, {len(albums or [])} albums, {len(recos or [])} recos — "
              f"fichiers statiques v={version} — {len(erreurs)} erreur(s), {len(avertissements)} avertissement(s)")
    print(("✅ " if not erreurs else "") + resume)
    return 1 if erreurs else 0


if __name__ == "__main__":
    sys.exit(main())
