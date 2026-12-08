// Point d'entrée : chargement des données, écran titre (3 emplacements), lancement de la partie.
import { C, $, tap, toast } from './ui/ctx.js';
import { makeRng } from './engine/rng.js';
import { listSlots, loadSlot, deleteSlot, askPersistence } from './save.js';
import { unlockAudio, sfx, music } from './audio.js';
import { drawPerson, JOUEUR } from './ui/art.js';
import { newGameState, persist, updateHud } from './ui/game.js';
import * as W from './ui/world.js';
import * as M from './ui/menus.js';
import { hooks as scriptHooks, runNamed } from './ui/script.js';
import { startBattle, trainerBattle } from './ui/battle-ui.js';

export const VERSION = '0.1.2';

// branchements entre modules
Object.assign(scriptHooks, { trainerBattle, chooseStarter: M.chooseStarter, shop: M.shop, choice: M.choice, endMilestone: M.endMilestone });
Object.assign(W.hooks, { battle: startBattle, trainerBattle, openReserve: M.reserveScreen });

$('bSac').onclick = () => { if (!C.busy && C.G) { sfx.menu(); M.bagScreen(); } };
$('bEquipe').onclick = () => { if (!C.busy && C.G) { sfx.menu(); M.teamScreen(); } };
$('bJournal').onclick = () => { if (!C.busy && C.G) { sfx.menu(); M.journalScreen(); } };
document.addEventListener('pointerdown', () => unlockAudio(), { capture: true, once: true });

async function boot() {
  M.applyFont();
  $('ver').textContent = 'Jalon 1 · v' + VERSION;
  try { C.D = await (await fetch('data/jeu.json')).json(); }
  catch (e) { $('titleBtns').innerHTML = '<p>Impossible de charger les données du jeu.</p>'; return; }
  C.rng = makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
  W.resize(); W.startLoop();
  addEventListener('resize', () => W.resize());
  await showTitle();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
}

async function showTitle() {
  const slots = await listSlots(), box = $('titleBtns');
  box.innerHTML = '';
  slots.forEach((g, i) => {
    const n = i + 1, b = document.createElement('button');
    b.className = 'btn slot' + (g ? '' : ''); b.dataset.slot = n;
    if (g) {
      const t = Math.floor((g.temps || 0) / 60);
      b.innerHTML = `<span>Partie ${n} · ${C.D.monde.cartes[g.carte]?.nom || ''}</span><small>${g.equipe.length} Échos · ${Object.keys(g.pris || {}).length} capturés · ${Math.floor(t / 60)} h ${String(t % 60).padStart(2, '0')}</small>`;
      tap(b, () => slotMenu(n, g));
    } else {
      b.innerHTML = `<span>Emplacement ${n} : nouvelle partie</span><small>Commencer l'histoire</small>`;
      tap(b, () => newGame(n));
    }
    box.appendChild(b);
  });
  $('title').classList.add('on');
}
function slotMenu(n, g) {
  const p = M.openPanel(`<h3>Partie ${n}</h3><div style="display:flex;flex-direction:column;gap:8px"><button class="btn primary" id="sGo">Continuer</button><button class="btn" id="sImp">Remplacer par une partie importée</button><button class="btn danger" id="sDel">Effacer cette partie</button></div>`);
  tap(p.querySelector('#sGo'), () => { M.closePanel(); startGame(g); });
  tap(p.querySelector('#sImp'), () => M.importScreen(n, () => { M.closeAll(); showTitle(); }));
  tap(p.querySelector('#sDel'), async () => { if (await M.confirmBox('Effacer définitivement cette partie ?', 'Effacer', 'Annuler')) { await deleteSlot(n); M.closeAll(); showTitle(); } });
}
function newGame(slot) {
  const p = M.openPanel(`<h3>Qui est l'arpenteur ?</h3><div class="starters">${Object.keys(JOUEUR).map(k => `<button class="starter" data-k="${k}"><canvas width="90" height="90"></canvas></button>`).join('')}</div>
    <div class="sect">Mode</div>
    <div class="modes"><button class="q mode on" data-m="normal"><b>Normal</b> : exigeant. Les Gardiens jouent avec une stratégie, les soins sont rares.</button>
    <button class="q mode" data-m="eprouvant"><b>Éprouvant</b> : Gardiens au potentiel maximal et mieux équipés. Aucun objet de soin pendant leurs combats.</button></div>
    <p class="muted" style="font-size:13px">On peut passer d'Éprouvant à Normal en cours de partie, jamais l'inverse. Choisis ton mode, puis touche ton arpenteur.</p>`);
  let mode = 'normal';
  p.querySelectorAll('.mode').forEach(b => tap(b, () => { mode = b.dataset.m; p.querySelectorAll('.mode').forEach(x => x.classList.toggle('on', x === b)); }));
  p.querySelectorAll('.starter').forEach(b => {
    const c = b.querySelector('canvas').getContext('2d'); drawPerson(c, 45, 58, 70, 'down', 0, JOUEUR[b.dataset.k]);
    tap(b, () => { M.closePanel(); startGame(newGameState(slot, b.dataset.k, mode), true); });
  });
}

let playTimer = null;
async function startGame(g, fresh = false) {
  C.G = g; C.busy = false;
  await askPersistence();
  $('title').classList.remove('on');
  W.resize(); W.setMap(g.carte); W.placePlayer(g.x, g.y, g.dir); music.play(C.D.monde.cartes[g.carte].musique || 'vallee');
  W.showZone(C.D.monde.cartes[g.carte].nom);
  updateHud(); persist(true);
  clearInterval(playTimer);
  playTimer = setInterval(() => { if (C.G && !document.hidden) C.G.temps = (C.G.temps || 0) + 5; }, 5000);
  if (fresh) { C.busy = true; try { await runNamed('prologue'); } finally { C.busy = false; persist(true); } }
}

document.addEventListener('visibilitychange', () => { if (document.hidden) persist(true); });
addEventListener('pagehide', () => persist(true));
setInterval(() => { if (C.G && !document.hidden) persist(); }, 20000);
window.addEventListener('error', e => console.error(e.error || e.message));

boot();

// accès pour les tests automatisés (Playwright) et le débogage depuis la console
window.__brumes = { C, W, M, startBattle };
