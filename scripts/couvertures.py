#!/usr/bin/env python3
"""Couvertures des séries (US-12, US-15) et de chaque tome (US-33), d'après les EAN des albums.

Usage : python3 scripts/couvertures.py            (seuls les EAN jamais testés sont demandés)
        python3 scripts/couvertures.py --reessayer (redemande aussi les EAN sans image)

Écrit :
- data/couvertures.json        { serie_id: url }            une couverture par série ;
- data/couvertures_tomes.json  { serie_id: { "tome": url } } une couverture par tome ;
- data/couvertures_tomes_absentes.json  { ean: "AAAA-MM-JJ" } EAN testés sans image sur Open Library.

Sources, par ordre de priorité :
1. Surcharges manuelles, reprises telles quelles :
   data/couvertures_manuelles.json ({ serie_id: url }) pour la série,
   data/couvertures_tomes_manuelles.json ({ serie_id: { "tome": url } }) pour un tome.
2. Open Library (API Covers, par ISBN) : un tome a une couverture si son EAN a une image ;
   la série prend celle de son premier tome (par numéro) qui en a une.

Open Library limite les requêtes par ISBN (environ 100 toutes les 5 minutes) : une requête
toutes les 3,2 s, et un EAN déjà trouvé ou déjà testé sans image n'est pas redemandé.
Un EAN sans image est retesté au bout de 90 jours, ou tout de suite avec --reessayer.
Python standard uniquement, sans dépendance ni clé d'API.
"""

import datetime
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DATA = RACINE / "data"
URL = "https://covers.openlibrary.org/b/isbn/{ean}-M.jpg?default=false"
URL_SITE = "https://covers.openlibrary.org/b/isbn/{ean}-M.jpg"
PAUSE = 3.2          # secondes entre deux requêtes (≈ 94 requêtes par 5 minutes)
RETEST_JOURS = 90


def lire(nom, defaut):
    chemin = DATA / nom
    return json.loads(chemin.read_text(encoding="utf-8")) if chemin.exists() else defaut


def ecrire(nom, contenu):
    (DATA / nom).write_text(json.dumps(contenu, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")


class SansRedirection(urllib.request.HTTPRedirectHandler):
    """Open Library répond 302 vers l'image (sur archive.org, lent) quand elle existe, 404 sinon
    (grâce à ?default=false) : la redirection suffit, inutile de la suivre."""
    def redirect_request(self, *args, **kwargs):
        return None


OUVREUR = urllib.request.build_opener(SansRedirection)


def a_une_couverture(ean):
    requete = urllib.request.Request(URL.format(ean=ean), method="HEAD",
                                     headers={"User-Agent": "bibliotheque-bd-couvertures"})
    try:
        with OUVREUR.open(requete, timeout=20) as reponse:
            return reponse.status == 200
    except urllib.error.HTTPError as e:
        if e.code in (301, 302, 303, 307, 308):
            return True
        if e.code == 404:
            return False
        raise


def cle_tome(tome):
    return str(tome)


def main():
    reessayer = "--reessayer" in sys.argv
    aujourdhui = datetime.date.today()
    series = lire("series.json", [])
    albums = lire("albums.json", [])
    ids = [s["id"] for s in series]
    manuelles = lire("couvertures_manuelles.json", {})
    manuelles_tomes = lire("couvertures_tomes_manuelles.json", {})
    anciennes = lire("couvertures_tomes.json", {})
    absentes = lire("couvertures_tomes_absentes.json", {})

    # EAN déjà connus avec une image Open Library (fichier précédent) : pas de nouvelle requête.
    deja_trouves = set()
    for tomes in anciennes.values():
        for url in tomes.values():
            m = re.fullmatch(r"https://covers\.openlibrary\.org/b/isbn/(\d{13})-M\.jpg", url)
            if m:
                deja_trouves.add(m.group(1))

    def a_tester(ean):
        if ean in deja_trouves:
            return False
        if ean in absentes and not reessayer:
            try:
                teste_le = datetime.date.fromisoformat(absentes[ean])
            except ValueError:
                return True
            return (aujourdhui - teste_le).days >= RETEST_JOURS
        return True

    candidats = sorted(
        (a for a in albums
         if isinstance(a.get("ean"), str) and re.fullmatch(r"\d{13}", a["ean"])
         and cle_tome(a["tome"]) not in manuelles_tomes.get(a["serie_id"], {})),
        key=lambda a: (a["serie_id"], a["tome"]))
    eans_a_tester = sorted({a["ean"] for a in candidats if a_tester(a["ean"])})
    if eans_a_tester:
        minutes = len(eans_a_tester) * PAUSE / 60
        print(f"{len(eans_a_tester)} EAN à tester sur Open Library (≈ {minutes:.0f} min)…", flush=True)

    trouves = set(deja_trouves)
    try:
        for i, ean in enumerate(eans_a_tester, 1):
            if i > 1:
                time.sleep(PAUSE)
            if a_une_couverture(ean):
                trouves.add(ean)
                absentes.pop(ean, None)
            else:
                absentes[ean] = aujourdhui.isoformat()
            if i % 25 == 0:
                print(f"  {i}/{len(eans_a_tester)}", flush=True)
    except (urllib.error.URLError, TimeoutError) as e:
        print(f"❌ Open Library injoignable ({e}) : aucun fichier n'est modifié.")
        return 1

    # Couverture de chaque tome : manuelle, sinon Open Library.
    par_tome = {}
    for a in candidats:
        if a["ean"] in trouves:
            par_tome.setdefault(a["serie_id"], {})[cle_tome(a["tome"])] = URL_SITE.format(ean=a["ean"])
    for sid, tomes in manuelles_tomes.items():
        par_tome.setdefault(sid, {}).update(tomes)

    # Couverture de la série : manuelle, sinon premier tome (par numéro) qui a une image Open Library.
    couvertures = {}
    for sid in ids:
        if sid in manuelles:
            couvertures[sid] = manuelles[sid]
            continue
        tomes_ol = sorted((a["tome"], a["ean"]) for a in candidats if a["serie_id"] == sid and a["ean"] in trouves)
        if tomes_ol:
            couvertures[sid] = URL_SITE.format(ean=tomes_ol[0][1])

    # On ne garde dans les absentes que les EAN encore présents dans les albums.
    eans_albums = {a["ean"] for a in candidats}
    absentes = {e: d for e, d in absentes.items() if e in eans_albums}

    ecrire("couvertures.json", couvertures)
    ecrire("couvertures_tomes.json", par_tome)
    ecrire("couvertures_tomes_absentes.json", absentes)

    nb_tomes = sum(len(t) for t in par_tome.values())
    nb_manuels = sum(len(t) for t in manuelles_tomes.values())
    print(f"✅ {len(couvertures)} séries sur {len(ids)} ont une couverture → data/couvertures.json")
    print(f"   dont {len(couvertures) - sum(1 for i in ids if i in manuelles)} Open Library et {sum(1 for i in ids if i in manuelles)} manuelles")
    print(f"✅ {nb_tomes} tomes ont une couverture ({nb_manuels} manuelles) → data/couvertures_tomes.json ; "
          f"{len(absentes)} EAN sans image sur Open Library")
    inconnues = sorted((set(manuelles) | set(manuelles_tomes)) - set(ids))
    if inconnues:
        print("⚠️  Surcharges ignorées (série inconnue) : " + ", ".join(inconnues))
    sans = [i for i in ids if i not in couvertures]
    if sans:
        print("Sans couverture de série (visuel par défaut) : " + ", ".join(sans))
    return 0


if __name__ == "__main__":
    sys.exit(main())
