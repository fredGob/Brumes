#!/usr/bin/env python3
"""Construit data/jeu.json à partir des tableaux de data-src/.

Usage : python3 tools/build_data.py

Le script vérifie les données et refuse de produire le JSON en cas d'erreur
(attaque inconnue, évolution qui boucle, carte sans sortie, etc.).
On peut ainsi équilibrer le jeu dans les CSV sans toucher au code.
"""
import csv
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data-src"
OUT = ROOT / "data" / "jeu.json"

STATS = ["hp", "atk", "def", "spa", "res", "spe"]
STAT_FR = {"pv": "hp", "atq": "atk", "def": "def", "pui": "spa", "res": "res", "vit": "spe"}
CATEGORIES = {"phys", "spec", "statut"}
STATUTS = {"brn", "psn", "tox", "par", "frz", "slp"}
METEOS = {"pluie", "canicule", "grele", "brume"}
TUILES_MARCHABLES = set(".,=pbfcAnvg")
TUILES_CONNUES = TUILES_MARCHABLES | set("T~rR#KHDLSXOMWZFUY")
MUSIQUES = {"vallee", "foret", "carriere"}
CORPS = {"quad", "oiseau", "boule", "golem", "serpent", "lanterne"}
TETES = {"pointues", "rondes", "cornes", "feuilles", "antennes", "crete", "aucune"}
QUEUES = {"flamme", "nageoire", "feuille", "eclair", "touffe", "dard", "aucune"}
MOTIFS = {"aucun", "taches", "rayures", "cristaux", "veines", "braises", "vagues"}

erreurs = []


def err(msg):
    erreurs.append(msg)


def lire_csv(nom):
    with open(SRC / nom, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f, delimiter=";"))


def liste(v, sep=","):
    return [x.strip() for x in (v or "").split(sep) if x.strip()]


# ---------------------------------------------------------------- types
types = {}
for r in lire_csv("types.csv"):
    types[r["id"]] = {"nom": r["nom"], "couleur": r["couleur"],
                      "x2": liste(r["tres_efficace"]), "x05": liste(r["peu_efficace"]), "x0": liste(r["sans_effet"])}
for t, d in types.items():
    for k in ("x2", "x05", "x0"):
        for c in d[k]:
            if c not in types:
                err(f"types.csv : {t} cite un type inconnu « {c} »")
table = {a: {d: 1.0 for d in types} for a in types}
for a, d in types.items():
    for c in d["x2"]:
        table[a][c] = 2.0
    for c in d["x05"]:
        table[a][c] = 0.5
    for c in d["x0"]:
        table[a][c] = 0.0

# ---------------------------------------------------------------- tempéraments
natures = {}
for r in lire_csv("natures.csv"):
    for k in ("plus", "moins"):
        if r[k] not in STATS[1:]:
            err(f"natures.csv : {r['id']} stat inconnue {r[k]}")
    natures[r["id"]] = {"nom": r["nom"], "plus": r["plus"], "moins": r["moins"]}

# ---------------------------------------------------------------- talents, objets
talents = {r["id"]: {"nom": r["nom"], "desc": r["description"]} for r in lire_csv("talents.csv")}
objets = {}
for r in lire_csv("objets.csv"):
    objets[r["id"]] = {"nom": r["nom"], "cat": r["categorie"], "prix": int(r["prix"] or 0),
                       "effet": r["effet"], "desc": r["description"]}


# ---------------------------------------------------------------- attaques
def parse_effet(code, qui):
    """Transforme « stat:adv:def-1 » ou « brn » en dictionnaire."""
    if not code:
        return None
    if code in STATUTS:
        return {"k": "statut", "s": code}
    if code in ("conf", "peur", "critique"):
        return {"k": code}
    m = re.fullmatch(r"stat:(soi|adv):(.+)", code)
    if m:
        chg = {}
        for part in m.group(2).split(","):
            mm = re.fullmatch(r"(atk|def|spa|res|spe)([+-]\d)", part.strip())
            if not mm:
                err(f"{qui} : effet de stat illisible « {part} »")
                continue
            chg[mm.group(1)] = int(mm.group(2))
        return {"k": "stat", "cible": m.group(1), "chg": chg}
    m = re.fullmatch(r"(soin|vol|recul):(\d+)", code)
    if m:
        return {"k": m.group(1), "v": int(m.group(2))}
    m = re.fullmatch(r"meteo:(\w+)", code)
    if m and m.group(1) in METEOS:
        return {"k": "meteo", "m": m.group(1)}
    err(f"{qui} : effet inconnu « {code} »")
    return None


attaques = {}
for r in lire_csv("attaques.csv"):
    qui = f"attaques.csv:{r['id']}"
    if r["type"] not in types:
        err(f"{qui} : type inconnu {r['type']}")
    if r["categorie"] not in CATEGORIES:
        err(f"{qui} : catégorie inconnue {r['categorie']}")
    if r["id"] in attaques:
        err(f"{qui} : doublon")
    a = {"nom": r["nom"], "type": r["type"], "cat": r["categorie"], "p": int(r["puissance"] or 0),
         "prec": int(r["precision"]) if r["precision"] else None, "pp": int(r["charges"]),
         "prio": int(r["priorite"] or 0), "desc": r["description"]}
    e = parse_effet(r["effet"], qui)
    if e:
        e["chance"] = int(r["chance"]) if r["chance"] else 100
        a["effet"] = e
    if a["cat"] != "statut" and a["p"] <= 0:
        err(f"{qui} : attaque offensive sans puissance")
    attaques[r["id"]] = a

# ---------------------------------------------------------------- Échos
echos = {}
ordre = []
for r in lire_csv("echos.csv"):
    sid = r["id"]
    qui = f"echos.csv:{sid}"
    ordre.append(sid)
    ts = [t for t in (r["type1"], r["type2"]) if t]
    for t in ts:
        if t not in types:
            err(f"{qui} : type inconnu {t}")
    tal = liste(r["talents"], "|")
    for t in tal:
        if t not in talents:
            err(f"{qui} : talent inconnu {t}")
    appr = []
    for tok in r["attaques"].split():
        m = re.fullmatch(r"(\d+):(\w+)", tok)
        if not m:
            err(f"{qui} : apprentissage illisible « {tok} »")
            continue
        if m.group(2) not in attaques:
            err(f"{qui} : attaque inconnue « {m.group(2)} »")
        appr.append([int(m.group(1)), m.group(2)])
    evo = None
    if r["evolue_en"]:
        k, _, v = r["evolution"].partition(":")
        if k not in ("niveau", "objet", "lien", "nuit"):
            err(f"{qui} : mode d'évolution inconnu {k}")
        evo = {"vers": r["evolue_en"], "mode": k, "val": int(v) if k == "niveau" else v}
        if k == "objet" and v not in objets:
            err(f"{qui} : objet d'évolution inconnu {v}")
    art = {"corps": r["corps"], "tete": r["tete"], "queue": r["queue"], "motif": r["motif"],
           "c1": r["couleur1"], "c2": r["couleur2"]}
    for k, ok in (("corps", CORPS), ("tete", TETES), ("queue", QUEUES), ("motif", MOTIFS)):
        if art[k] not in ok:
            err(f"{qui} : {k} inconnu « {art[k]} »")
    echos[sid] = {"nom": r["nom"], "types": ts, "base": [int(r[k]) for k in STAT_FR], "role": r["role"],
                  "talents": tal, "evo": evo, "capture": int(r["capture"] or 0), "xp": int(r["xp"]),
                  "art": art, "appr": sorted(appr), "desc": r["description"]}

for sid, e in echos.items():
    if e["evo"] and e["evo"]["vers"] not in echos:
        err(f"echos.csv:{sid} : évolue en un Écho inconnu {e['evo']['vers']}")
# boucles d'évolution
for sid in echos:
    vus, cur = set(), sid
    while cur and echos.get(cur) and echos[cur]["evo"]:
        if cur in vus:
            err(f"echos.csv : boucle d'évolution autour de {sid}")
            break
        vus.add(cur)
        cur = echos[cur]["evo"]["vers"]
# stade (1 = base)
for sid in echos:
    echos[sid]["stade"] = 1
changed = True
while changed:
    changed = False
    for sid, e in echos.items():
        if e["evo"] and e["evo"]["vers"] in echos:
            cible = echos[e["evo"]["vers"]]
            if cible["stade"] < e["stade"] + 1:
                cible["stade"] = e["stade"] + 1
                changed = True

# ---------------------------------------------------------------- monde
monde = json.loads((SRC / "monde.json").read_text(encoding="utf-8"))
cartes = {}
for cid, c in monde["cartes"].items():
    lignes = (SRC / "maps" / c["fichier"]).read_text(encoding="utf-8").splitlines()
    lignes = [l for l in lignes if l.strip()]
    w = len(lignes[0])
    for i, l in enumerate(lignes):
        if len(l) != w:
            err(f"carte {cid} : ligne {i} de largeur {len(l)} au lieu de {w}")
        for ch in l:
            if ch not in TUILES_CONNUES:
                err(f"carte {cid} : tuile inconnue « {ch} » ligne {i}")
    c = dict(c)
    c["tuiles"] = lignes
    c["l"], c["h"] = w, len(lignes)
    sorties = [d for d in ("nord", "sud", "est", "ouest") if d in c]
    if not sorties:
        err(f"carte {cid} : aucune sortie")
    for d in sorties:
        if c[d]["vers"] not in monde["cartes"]:
            err(f"carte {cid} : sortie {d} vers carte inconnue")
            continue
        bord = {"nord": lignes[0], "sud": lignes[-1], "ouest": "".join(l[0] for l in lignes), "est": "".join(l[-1] for l in lignes)}[d]
        if "=" not in bord:
            err(f"carte {cid} : sortie {d} sans chemin sur le bord")
        # la case d'arrivée en face doit être praticable (même colonne ou même ligne)
        if "pos" not in c[d]:
            dest = (SRC / "maps" / monde["cartes"][c[d]["vers"]]["fichier"]).read_text(encoding="utf-8").splitlines()
            dest = [l for l in dest if l.strip()]
            for i, ch in enumerate(bord):
                if ch != "=":
                    continue
                x, y = {"nord": (i, len(dest) - 2), "sud": (i, 1), "est": (1, i), "ouest": (len(dest[0]) - 2, i)}[d]
                if not (0 <= y < len(dest) and 0 <= x < len(dest[0])) or dest[y][x] not in TUILES_MARCHABLES:
                    err(f"carte {cid} : la sortie {d} (case {i}) arrive sur un obstacle dans {c[d]['vers']} ({x},{y})")
    if c.get("musique", "vallee") not in MUSIQUES:
        err(f"carte {cid} : musique inconnue {c.get('musique')}")
    for zone, enc in c.get("rencontres", {}).items():
        for ent in enc["table"]:
            if ent[0] not in echos:
                err(f"carte {cid} : rencontre avec Écho inconnu {ent[0]}")
    cartes[cid] = c


def tuile(cid, x, y):
    c = cartes[cid]
    if not (0 <= x < c["l"] and 0 <= y < c["h"]):
        return None
    return c["tuiles"][y][x]


for p in monde["pnj"]:
    t = tuile(p["carte"], p["x"], p["y"])
    if t is None or t not in TUILES_MARCHABLES:
        err(f"pnj {p['id']} : position hors carte ou sur un obstacle ({t})")
    if "script" in p and p["script"] not in monde["scripts"]:
        err(f"pnj {p['id']} : script inconnu {p['script']}")
    if "dresseur" in p and p["dresseur"] not in monde["dresseurs"]:
        err(f"pnj {p['id']} : dresseur inconnu {p['dresseur']}")
for o in monde["objets_sol"]:
    if o["objet"] not in objets:
        err(f"objet au sol {o['id']} : objet inconnu")
    t = tuile(o["carte"], o["x"], o["y"])
    if t is None or t not in TUILES_MARCHABLES:
        err(f"objet au sol {o['id']} : position invalide ({t})")
for did, d in monde["dresseurs"].items():
    for ent in d["equipe"]:
        if ent[0] not in echos:
            err(f"dresseur {did} : Écho inconnu {ent[0]}")
        if len(ent) > 2 and ent[2] not in talents:
            err(f"dresseur {did} : talent inconnu {ent[2]}")
    for o in d.get("objets", []):
        if o not in objets:
            err(f"dresseur {did} : objet inconnu {o}")
    if d["ia"] not in ("simple", "tactique", "gardien"):
        err(f"dresseur {did} : IA inconnue")
for bid, b in monde["boutiques"].items():
    for o in b["objets"]:
        if o not in objets:
            err(f"boutique {bid} : objet inconnu {o}")


def verifier_script(nom, etapes):
    for e in etapes:
        op = e[0]
        if op == "si":
            verifier_script(nom, e[2])
            verifier_script(nom, e[3] if len(e) > 3 else [])
        elif op == "choix":
            for _, sous in e[2]:
                verifier_script(nom, sous)
        elif op in ("donne", "prend") and e[1] not in objets:
            err(f"script {nom} : objet inconnu {e[1]}")
        elif op == "combat" and e[1] not in monde["dresseurs"]:
            err(f"script {nom} : dresseur inconnu {e[1]}")
        elif op == "boutique" and e[1] not in monde["boutiques"]:
            err(f"script {nom} : boutique inconnue {e[1]}")
        elif op in ("quete", "quete_finie") and e[1] not in monde["quetes"]:
            err(f"script {nom} : quête inconnue {e[1]}")
        elif op not in ("dit", "narre", "si", "choix", "drapeau", "rep", "donne", "eclats", "combat",
                        "starter", "soin", "boutique", "quete", "quete_finie", "fin_jalon", "prend"):
            err(f"script {nom} : instruction inconnue {op}")


for nom, s in monde["scripts"].items():
    verifier_script(nom, s)
for cid, s in monde["sceaux"].items():
    if cid not in cartes:
        err(f"sceau sur une carte inconnue {cid}")
    elif tuile(cid, s["x"], s["y"]) != "O":
        err(f"sceau {cid} : pas de tuile O en {s['x']},{s['y']}")
    if s["script"] not in monde["scripts"]:
        err(f"sceau {cid} : script inconnu")
    if "drapeau" not in s:
        err(f"sceau {cid} : drapeau manquant")

# ---------------------------------------------------------------- sortie
if erreurs:
    print(f"{len(erreurs)} erreur(s) dans les données :", file=sys.stderr)
    for e in erreurs:
        print("  -", e, file=sys.stderr)
    sys.exit(1)

jeu = {
    "version": 1,
    "types": types, "table": table, "natures": natures, "talents": talents, "objets": objets,
    "attaques": attaques, "echos": echos, "ordre": ordre,
    "monde": {k: v for k, v in monde.items() if k != "cartes"} | {"cartes": cartes},
}
OUT.parent.mkdir(exist_ok=True)
OUT.write_text(json.dumps(jeu, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"OK : {len(echos)} Échos, {len(attaques)} attaques, {len(objets)} objets, {len(cartes)} cartes → {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} Ko)")
