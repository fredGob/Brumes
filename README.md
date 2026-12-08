# Brumes

RPG de capture et de combat au tour par tour pour adultes, jouable sur téléphone comme une appli installée (PWA).
Il reprend le moteur et les recettes de *Pattes d'Aventure* : monde vu de dessus, toucher pour marcher, bouton A, capture, équipe de 6, évolutions, encyclopédie, sauvegarde et export.

**Jalon 1** : la Basse-Vallée jouable de bout en bout, de l'arrivée au Gué-des-Saules jusqu'au premier Sceau brisé.

## Contenu du jalon 1

- 3 cartes : Gué-des-Saules, Route des Prés-Gris, Moulin-aux-Brumes.
- 22 Échos (dont 3 de départ), 52 attaques, 14 talents, 9 objets.
- 11 types avec la table de la spec, 6 statistiques, tempérament, potentiel (étoiles), talent, objet tenu.
- Combats : 4 attaques avec priorité et effets, statuts, crans de statistiques, météo, coups critiques, confusion, peur.
- IA en trois niveaux : simple (sauvages), tactique (dresseurs), gardien (soins, changements d'Écho).
- 5 dresseurs qui repèrent le joueur, le Gardien Aubin, un dilemme avec réputation (Halcyon et villages).
- Haltes espacées (soin + réserve), plafond de niveau avant le Sceau, sac limité à 5 soins par objet.
- Brume animée, cycle jour et nuit réel (Lanterneau n'apparaît que la nuit), cris générés par espèce.
- 3 emplacements de sauvegarde (IndexedDB, stockage persistant), export et import par fichier ou code.
- Fonctionne hors ligne après le premier lancement.

## Organisation du code

| Dossier | Contenu |
|---|---|
| `data-src/` | **Les tableaux à modifier** : Échos, attaques, talents, objets, types, tempéraments (CSV, séparateur `;`), cartes (`maps/*.txt`) et histoire (`monde.json`). |
| `data/jeu.json` | Généré par le script Python. Ne pas modifier à la main. |
| `js/engine/` | Règles pures, sans affichage : `battle.js` (combat), `creature.js` (stats, XP, évolution), `rng.js` (hasard à graine). |
| `js/ui/` | Écrans : monde (`world.js`), combat (`battle-ui.js`), menus, dialogues, dessins (`art.js`). |
| `js/save.js` | Sauvegarde, versions et migrations, export. |
| `tools/` | Script de build, simulateur d'équilibrage, galerie des Échos. Ne sont pas déployés. |
| `tests/` | Tests du moteur (Node) et parcours téléphone (Playwright). |

## Modifier les données, étape par étape

1. Ouvre le tableau voulu dans `data-src/` (par exemple `echos.csv` dans LibreOffice, séparateur `;`).
2. Modifie une valeur : une statistique, une puissance d'attaque, un taux de capture…
3. Lance le build :
   ```
   python3 tools/build_data.py
   ```
4. Si une donnée est incohérente (attaque inconnue, évolution qui boucle, carte sans sortie, PNJ dans un mur…), le script liste les erreurs et ne produit rien.
5. Sinon il écrit `data/jeu.json`. Recharge le jeu : la modification est prise en compte.

Format des colonnes un peu particulières :
- `echos.csv` → `attaques` : `niveau:attaque` séparés par des espaces (`1:griffure 5:flammeche`).
- `echos.csv` → `evolution` : `niveau:18`, `objet:fragment_charge` ou `lien:`.
- `attaques.csv` → `effet` : `brn`, `psn`, `tox`, `par`, `frz`, `slp`, `conf`, `peur`, `critique`, `stat:adv:def-1`, `stat:soi:atk+1,spa+1`, `soin:50`, `vol:50`, `recul:25`, `meteo:pluie`.

## Tester, étape par étape

1. Tests du moteur de combat (aucune installation) :
   ```
   node --test tests/*.test.mjs
   ```
2. Lancer le jeu en local :
   ```
   npx http-server -p 8080 -c-1 .
   ```
   puis ouvrir http://localhost:8080 (ou l'adresse IP du PC depuis le téléphone, sur le même Wi-Fi).
3. Parcours complet en émulation téléphone (serveur lancé, Playwright et Chrome installés) :
   ```
   node tests/e2e.mjs
   ```
4. Équilibrage par simulation (tournoi IA contre IA et difficulté du Gardien) :
   ```
   node tools/simulate.mjs 12 40
   ```
5. Galerie de tous les Échos : http://localhost:8080/tools/galerie.html

## Mettre en ligne chez Hostinger, étape par étape

1. Dans hPanel, active le certificat SSL gratuit du domaine (le mode hors ligne exige le HTTPS).
2. Crée un dossier `brumes/` dans `public_html/`.
3. Dépose dedans, par le gestionnaire de fichiers ou en FTP : `index.html`, `manifest.webmanifest`, `sw.js`, `.htaccess`, et les dossiers `css/`, `js/`, `data/`, `icons/`. Inutile d'envoyer `data-src/`, `tools/` et `tests/`.
4. Ouvre `https://ton-domaine/brumes/` dans le navigateur du téléphone (Vanadium, Chrome…), puis « Installer l'application » ou « Ajouter à l'écran d'accueil ».
5. À chaque mise à jour : change `VERSION` dans `sw.js` (et dans `js/main.js`), puis redépose les fichiers. Les joueurs reçoivent la nouvelle version au lancement suivant.

## Sauvegardes

Chaque sauvegarde porte un numéro de version (`SAVE_VERSION` dans `js/save.js`). Si la structure change, on ajoute une fonction dans `MIGRATIONS` : les anciennes parties sont mises à niveau automatiquement au chargement.
