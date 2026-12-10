// Règles d'un Écho : statistiques, création, expérience, apprentissage.
// Aucune dépendance à l'affichage : utilisable dans le navigateur et dans Node.

export const STATS = ['hp', 'atk', 'def', 'spa', 'res', 'spe'];
export const STAT_NOM = { hp: 'PV', atk: 'Attaque', def: 'Défense', spa: 'Puissance', res: 'Résistance', spe: 'Vitesse' };
export const NIVEAU_MAX = 60;

let UID = 1;
export function newUid(rng) { return (Math.floor(rng.next() * 1e9) * 100 + (UID++ % 100)); }

// Coût en XP pour passer du niveau L au niveau L+1.
export function xpNeed(L) { return Math.round(8 + 1.6 * L * L); }

export function calcStats(D, m) {
  const S = D.echos[m.sp], L = m.lvl, N = D.natures[m.nature] || {};
  const out = {};
  STATS.forEach((k, i) => {
    const B = S.base[i], star = 1 + 0.05 * ((m.pot && m.pot[i]) || 0), aff = Math.floor(((m.aff && m.aff[i]) || 0) / 2);
    if (k === 'hp') out.hp = Math.floor((Math.floor(2 * B * L / 100) + L + 10) * star) + aff;
    else {
      const nat = N.plus === k ? 1.1 : N.moins === k ? 0.9 : 1;
      out[k] = Math.floor((Math.floor(2 * B * L / 100) + 5) * nat * star) + aff;
    }
  });
  return out;
}
export const maxHp = (D, m) => calcStats(D, m).hp;

// Attaques connues à un niveau : les 4 dernières apprises.
export function movesAtLevel(D, sp, lvl) {
  const ids = [];
  for (const [l, mv] of D.echos[sp].appr) if (l <= lvl && !ids.includes(mv)) ids.push(mv);
  return ids.slice(-4);
}
export function moveSlot(D, id) { return { id, pp: D.attaques[id].pp }; }

const POT_TIRAGE = [[0, 35], [1, 35], [2, 22], [3, 8]];

export function newEcho(D, sp, lvl, rng, opts = {}) {
  const S = D.echos[sp];
  if (!S) throw new Error('Écho inconnu : ' + sp);
  const natures = Object.keys(D.natures);
  const m = {
    uid: newUid(rng), sp, lvl, xp: 0,
    nature: opts.nature || rng.pick(natures),
    pot: opts.pot || STATS.map(() => rng.weighted(POT_TIRAGE)),
    aff: [0, 0, 0, 0, 0, 0],
    talent: opts.talent || rng.pick(S.talents),
    moves: (opts.moves || movesAtLevel(D, sp, lvl)).map(id => moveSlot(D, id)),
    item: opts.item || null,
    status: null, lien: 0,
    irise: opts.irise ?? rng.chance(1 / 512),
  };
  m.hp = maxHp(D, m);
  return m;
}

// Ajoute de l'XP et renvoie la liste des événements (niveaux, attaques apprises ou proposées).
export function gainXp(D, m, amount, cap = NIVEAU_MAX) {
  const ev = [];
  if (m.lvl >= cap) return ev;
  m.xp += amount;
  while (m.lvl < cap && m.xp >= xpNeed(m.lvl)) {
    m.xp -= xpNeed(m.lvl);
    const before = maxHp(D, m);
    m.lvl++;
    if (m.hp > 0) m.hp += maxHp(D, m) - before;
    m.lien = Math.min(255, (m.lien || 0) + 4);
    ev.push({ t: 'niveau', uid: m.uid, lvl: m.lvl });
    for (const [l, mv] of D.echos[m.sp].appr) {
      if (l !== m.lvl || m.moves.some(s => s.id === mv)) continue;
      if (m.moves.length < 4) { m.moves.push(moveSlot(D, mv)); ev.push({ t: 'apprend', uid: m.uid, move: mv }); }
      else ev.push({ t: 'propose', uid: m.uid, move: mv });
    }
  }
  if (m.lvl >= cap) m.xp = 0;
  return ev;
}

// Évolution disponible (par niveau ou objet) ?
export function evolutionReady(D, m, ctx = {}) {
  const e = D.echos[m.sp].evo;
  if (!e) return null;
  if (e.mode === 'niveau' && m.lvl >= e.val) return e.vers;
  if (e.mode === 'objet' && ctx.objet === e.val) return e.vers;
  if (e.mode === 'lien' && (m.lien || 0) >= 220) return e.vers;
  if (e.mode === 'nuit' && ctx.nuit && m.lvl >= (e.val || 0)) return e.vers;
  return null;
}
export function evolve(D, m, to) {
  const before = maxHp(D, m);
  const idx = Math.max(0, D.echos[m.sp].talents.indexOf(m.talent));
  m.sp = to;
  if (!D.echos[to].talents.includes(m.talent)) {
    const t = D.echos[to].talents;
    m.talent = t[Math.min(idx, t.length - 1)];
  }
  m.hp = Math.max(1, m.hp + maxHp(D, m) - before);
}

export function typeEff(D, atkType, defTypes) {
  let e = 1;
  for (const t of defTypes) e *= D.table[atkType][t];
  return e;
}
export function nameOf(D, m) { return D.echos[m.sp].nom; }
