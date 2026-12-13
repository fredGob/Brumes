#!/usr/bin/env python3
"""Prépare l'archive à déposer chez Hostinger, dans un sous-dossier du site.

Usage : python3 tools/paquet.py
Produit dist/brumes-<version>.zip, qui contient un dossier brumes/ avec seulement
les fichiers utiles au jeu (pas de data-src, tools ni tests).
"""
import re
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FICHIERS = ["index.html", "manifest.webmanifest", "sw.js", ".htaccess"]
DOSSIERS = ["css", "js", "data", "icons", "audio"]

# 1. données à jour (refuse de continuer si les tableaux contiennent une erreur)
if subprocess.run([sys.executable, str(ROOT / "tools" / "build_data.py")]).returncode:
    sys.exit("Données invalides : archive non produite.")

# 2. même numéro de version dans sw.js et js/main.js
v_sw = re.search(r"VERSION = 'brumes-([\d.]+)'", (ROOT / "sw.js").read_text(encoding="utf-8")).group(1)
v_js = re.search(r"VERSION = '([\d.]+)'", (ROOT / "js" / "main.js").read_text(encoding="utf-8")).group(1)
if v_sw != v_js:
    sys.exit(f"Versions différentes : sw.js {v_sw}, js/main.js {v_js}. Mets le même numéro aux deux endroits.")

# 3. archive
out = ROOT / "dist" / f"brumes-{v_sw}.zip"
out.parent.mkdir(exist_ok=True)
n = 0
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for f in FICHIERS:
        z.write(ROOT / f, f"brumes/{f}"); n += 1
    for d in DOSSIERS:
        for p in sorted((ROOT / d).rglob("*")):
            if p.is_file() and p.name != "LISEZMOI.txt":
                z.write(p, f"brumes/{p.relative_to(ROOT).as_posix()}"); n += 1
print(f"OK : {n} fichiers → {out.relative_to(ROOT)} ({out.stat().st_size // 1024} Ko)")
