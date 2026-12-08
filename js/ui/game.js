// Règles de la partie hors combat : sac, équipe, réserve, réputation, plafond de niveau, sauvegarde.
import { C, $ } from './ctx.js';
import { saveSlot } from '../save.js';
import { maxHp } from '../engine/creature.js';
import { typeIcon } from './art.js';

export const SAC_MAX_SOIN = 5;
export const FACTIONS = { halcyon: 'Halcyon', cercle: 'Cercle', affranchis: 'Affranchis', villages: 'Villages' };

export function newGameState(slot, look, mode = 'normal') {
  const dep = C.D.monde.depart;
  return {
    v: 1, slot, look, mode, debut: Date.now(), temps: 0,
    carte: dep.carte, x: dep.x, y: dep.y, dir: dep.dir,
    equipe: [], reserve: [], sac: {}, eclats: dep.eclats,
    rep: { halcyon: 0, cercle: 0, affranchis: 0, villages: 0 },
    flags: {}, quetes: {}, vus: {}, pris: {}, sol: {}, dresseurs: {},
    halte: { carte: 'gue', x: 12, y: 10 },
  };
}

let saveTm = null;
export function persist(now = false) {
  if (!C.G) return;
  clearTimeout(saveTm);
  const go = () => saveSlot(C.G);
  if (now) return go();
  saveTm = setTimeout(go, 400);
}

export function itemCount(id) { return C.G.sac[id] || 0; }
export function addItem(id, n = 1) {
  const O = C.D.objets[id];
  let cur = itemCount(id), add = n;
  if (O.cat === 'soin') add = Math.max(0, Math.min(n, SAC_MAX_SOIN - cur));
  C.G.sac[id] = cur + add;
  return add;
}
export function useItem(id) { if (itemCount(id) > 0) { C.G.sac[id]--; if (!C.G.sac[id]) delete C.G.sac[id]; return true; } return false; }

export function addEcho(m) {
  m.hp = Math.max(m.hp, 0);
  C.G.vus[m.sp] = 1; C.G.pris[m.sp] = 1;
  if (C.G.equipe.length < 6) { C.G.equipe.push(m); return 'equipe'; }
  C.G.reserve.push(m); return 'reserve';
}

export function healAll() {
  for (const m of C.G.equipe.concat(C.G.reserve)) {
    m.hp = maxHp(C.D, m); m.status = null;
    for (const s of m.moves) s.pp = C.D.attaques[s.id].pp;
  }
}

export function levelCap() {
  for (const p of C.D.monde.plafond_niveau || []) if (!C.G.flags[p.avant]) return p.niveau;
  return 60;
}
export function zoneLevel(carte = C.G.carte) {
  const r = C.D.monde.cartes[carte].rencontres;
  if (!r) return 5;
  return Math.max(...Object.values(r).map(z => z.niveaux[1]));
}

export function changeRep(f, d) {
  C.G.rep[f] = Math.max(-3, Math.min(3, (C.G.rep[f] || 0) + d));
}
export function priceOf(id, faction) {
  const base = C.D.objets[id].prix, r = faction ? (C.G.rep[faction] || 0) : 0;
  return Math.round(base * (1 - 0.1 * r));
}

export function updateHud() {
  if (!C.G) return;
  const r = C.G.rep, sign = n => (n > 0 ? '+' : '') + n;
  $('hinfo').innerHTML = `<div>${C.G.eclats.toLocaleString('fr-FR')} Éclats</div>`
    + `<div class="rep">${Object.entries(FACTIONS).filter(([k]) => r[k] || k === 'halcyon').map(([k, n]) => `<span>${n} <b>${sign(r[k] || 0)}</b></span>`).join('')}</div>`;
}

export function hpColor(f) { return f > 0.5 ? '#6fae6a' : f > 0.2 ? '#d8b040' : '#c8584a'; }
export function typesHtml(sp, size = 16) { return C.D.echos[sp].types.map(t => typeIcon(C.D, t, size)).join(''); }
