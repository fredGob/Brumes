// Moteur de combat pur : aucune dépendance à l'affichage.
// Un tour se résout en une liste d'événements que l'interface anime ensuite.
// Le hasard passe par state.rng : un combat se rejoue à l'identique avec la même graine.
import { calcStats, maxHp, gainXp, typeEff, nameOf, STAT_NOM } from './creature.js';
import { makeRng } from './rng.js';

export const MOI = 0, ADV = 1;
const LUTTE = { nom: 'Lutte', type: 'brume', cat: 'phys', p: 50, prec: null, pp: 1, prio: 0, effet: { k: 'recul', v: 25, chance: 100 } };
const STATUT_NOM = { brn: 'brûlé', psn: 'empoisonné', tox: 'gravement empoisonné', par: 'paralysé', frz: 'gelé', slp: 'endormi' };
const METEO_NOM = { pluie: 'Il pleut.', canicule: 'Une chaleur écrasante tombe sur le terrain.', grele: 'La grêle commence à tomber.', brume: 'Une brume épaisse recouvre le terrain.' };
const METEO_FIN = { pluie: 'La pluie s\'arrête.', canicule: 'La chaleur retombe.', grele: 'La grêle cesse.', brume: 'La brume se dissipe.' };
const IMMUNITE = { brn: ['braise'], psn: ['venin'], tox: ['venin'], par: ['orage'], frz: ['givre'] };

// ------------------------------------------------------------------ création
// opt = { kind:'wild'|'trainer', D, player:{team, nom}, foe:{team, nom, ia, objets}, seed, zoneLevel, cap, meteo }
export function createBattle(opt) {
  const D = opt.D;
  const rng = opt.rng || makeRng(opt.seed);
  const side = (s, isFoe) => ({
    nom: s.nom || '', team: s.team, active: Math.max(0, s.team.findIndex(m => m.hp > 0)),
    ia: isFoe ? (s.ia || 'simple') : null, objets: [...(s.objets || [])], v: freshVolatile(),
  });
  const st = {
    D, rng, kind: opt.kind, sides: [side(opt.player, false), side(opt.foe, true)],
    meteo: opt.meteo ? { k: opt.meteo, n: Infinity, perm: true } : null,
    tour: 0, result: null, needSwitch: false, tries: 0,
    zoneLevel: opt.zoneLevel || 1, cap: opt.cap || 60, noItems: !!opt.noItems,
    part: new Map(), // uid adverse -> Set(uid joueur ayant combattu)
    eclats: opt.eclats || 0, learnQueue: [], seen: new Set(), ko: new Set(),
  };
  noteParticipation(st);
  st.seen.add(active(st, ADV).sp);
  return st;
}
function freshVolatile() { return { stages: { atk: 0, def: 0, spa: 0, res: 0, spe: 0 }, conf: 0, peur: false, toxN: 1, moved: false }; }
export const active = (st, s) => st.sides[s].team[st.sides[s].active];
function noteParticipation(st) {
  const foe = active(st, ADV), me = active(st, MOI);
  if (!foe || !me) return;
  if (!st.part.has(foe.uid)) st.part.set(foe.uid, new Set());
  st.part.get(foe.uid).add(me.uid);
}
export function label(st, s, m = active(st, s)) {
  const n = nameOf(st.D, m);
  if (s === MOI) return n;
  return st.kind === 'wild' ? `${n} sauvage` : `${n} adverse`;
}

// ------------------------------------------------------------------ calculs
const stageMult = n => n >= 0 ? (2 + n) / 2 : 2 / (2 - n);
export function effStat(st, s, k) {
  const m = active(st, s), v = st.sides[s].v;
  let x = calcStats(st.D, m)[k] * stageMult(v.stages[k] || 0);
  if (k === 'spe') {
    if (m.status && m.status.k === 'par') x *= 0.5;
    if (m.talent === 'houle' && st.meteo?.k === 'pluie') x *= 1.5;
    if (m.talent === 'nebrume' && st.meteo?.k === 'brume') x *= 1.5;
  }
  return x;
}
export function moveData(st, m, slotIdx) {
  if (slotIdx === -1) return LUTTE;
  return st.D.attaques[m.moves[slotIdx].id];
}
function typesOf(st, m) { return st.D.echos[m.sp].types; }

// Dégâts : D = ((2N/5+2)·P·A/R / 50 + 2) · Mtype · E · C · α
export function computeDamage(st, as, ds, mv, opts = {}) {
  const D = st.D, att = active(st, as), def = active(st, ds), rng = st.rng;
  const phys = mv.cat === 'phys';
  const E = typeEff(D, mv.type, typesOf(st, def));
  if (E === 0) return { dmg: 0, eff: 0, crit: false };
  const vA = st.sides[as].v, vD = st.sides[ds].v;
  let crit = false;
  if (def.talent !== 'cuirasse') {
    const pc = (mv.effet?.k === 'critique' ? 0.18 : 0.06) + ((att.lien || 0) >= 200 ? 0.03 : 0);
    crit = opts.noRandom ? false : rng.chance(pc);
  }
  // un critique ignore les baisses de l'attaquant et les hausses du défenseur
  const kA = phys ? 'atk' : 'spa', kR = phys ? 'def' : 'res';
  let A = calcStats(D, att)[kA] * stageMult(crit ? Math.max(0, vA.stages[kA]) : vA.stages[kA]);
  let R = calcStats(D, def)[kR] * stageMult(crit ? Math.min(0, vD.stages[kR]) : vD.stages[kR]);
  let base = Math.floor(Math.floor(Math.floor(2 * att.lvl / 5 + 2) * mv.p * A / R) / 50) + 2;
  let mod = 1;
  if (typesOf(st, att).includes(mv.type)) mod *= 1.5;
  mod *= E;
  if (crit) mod *= 1.5;
  if (phys && att.status?.k === 'brn') mod *= 0.5;
  const w = st.meteo?.k;
  if (w === 'pluie') { if (mv.type === 'maree') mod *= 1.5; if (mv.type === 'braise') mod *= 0.5; }
  if (w === 'canicule') { if (mv.type === 'braise') mod *= 1.5; if (mv.type === 'maree') mod *= 0.5; }
  const bas = att.hp <= maxHp(D, att) / 3;
  if (bas && att.talent === 'acharne' && typesOf(st, att).includes(mv.type)) mod *= 1.3;
  if (bas && att.talent === 'surtension' && mv.type === 'orage') mod *= 1.3;
  if (def.talent === 'ecorce' && E > 1) mod *= 0.75;
  if (phys && att.item === 'bandeau') mod *= 1.2;
  const alpha = opts.noRandom ? (opts.alpha ?? 0.925) : 0.85 + rng.next() * 0.15;
  const dmg = Math.max(1, Math.floor(base * mod * alpha));
  return { dmg, eff: E, crit };
}

// ------------------------------------------------------------------ actions possibles
export function legalMoves(st, s) {
  const m = active(st, s);
  const ok = m.moves.map((sl, i) => sl.pp > 0 ? i : -1).filter(i => i >= 0);
  return ok.length ? ok : [-1];
}
export function canSwitchTo(st, s, i) { const m = st.sides[s].team[i]; return !!m && m.hp > 0 && i !== st.sides[s].active; }

// ------------------------------------------------------------------ IA
function expected(st, as, ds, mv) {
  if (mv.cat === 'statut') return 0;
  const r = computeDamage(st, as, ds, mv, { noRandom: true });
  const acc = mv.prec ? mv.prec / 100 : 1;
  return r.dmg * acc;
}
function statusApplicable(st, ds, s, attacker) {
  const m = active(st, ds);
  if (m.status) return false;
  const imm = IMMUNITE[s] || [];
  if (typesOf(st, m).some(t => imm.includes(t)) && !(attacker?.talent === 'corrosion' && (s === 'psn' || s === 'tox'))) return false;
  if (s === 'slp' && m.talent === 'vigilance') return false;
  return true;
}
function scoreMove(st, s, idx) {
  const o = 1 - s, me = active(st, s), foe = active(st, o), mv = moveData(st, me, idx);
  const hpF = foe.hp, hpM = me.hp, mxM = maxHp(st.D, me);
  if (mv.cat !== 'statut') {
    const e = expected(st, s, o, mv);
    let sc = Math.min(1, e / Math.max(1, hpF));
    if (e >= hpF) sc += 0.5 + (mv.prio > 0 ? 0.3 : 0);
    return sc;
  }
  const ef = mv.effet || {};
  if (ef.k === 'statut') {
    if (!statusApplicable(st, o, ef.s, me)) return 0;
    let sc = ef.s === 'slp' ? 0.6 : ef.s === 'tox' ? 0.5 : 0.42;
    if (ef.s === 'par' && effStat(st, o, 'spe') > effStat(st, s, 'spe')) sc += 0.15;
    if (ef.s === 'brn' && calcStats(st.D, foe).atk > calcStats(st.D, foe).spa) sc += 0.15;
    return sc * (hpF / maxHp(st.D, foe));
  }
  if (ef.k === 'soin') return hpM < mxM * 0.4 ? 0.75 : hpM < mxM * 0.6 ? 0.3 : 0;
  if (ef.k === 'stat') {
    const v = st.sides[ef.cible === 'soi' ? s : o].v;
    const ks = Object.keys(ef.chg);
    if (ef.cible === 'soi') return (hpM > mxM * 0.7 && ks.every(k => v.stages[k] < 2)) ? 0.38 : 0.05;
    return ks.every(k => v.stages[k] > -2) ? 0.2 : 0.02;
  }
  if (ef.k === 'meteo') {
    if (st.meteo) return 0;
    const t = typesOf(st, me);
    const good = (ef.m === 'pluie' && (t.includes('maree') || me.talent === 'houle')) || (ef.m === 'canicule' && t.includes('braise'))
      || (ef.m === 'grele' && t.includes('givre')) || (ef.m === 'brume' && (t.includes('ombre') || t.includes('brume')));
    return good ? 0.3 : 0.05;
  }
  return 0.1;
}
function matchup(st, s, cand) {
  // intérêt d'envoyer cand (index d'équipe du camp s) contre l'Écho actif adverse
  const side = st.sides[s], keep = side.active, keepV = side.v;
  side.active = cand; side.v = freshVolatile();
  const o = 1 - s;
  const off = Math.max(0, ...active(st, s).moves.map((sl, i) => sl.pp > 0 ? Math.min(1.2, expected(st, s, o, moveData(st, active(st, s), i)) / Math.max(1, active(st, o).hp)) : 0));
  const deff = Math.max(0, ...active(st, o).moves.map((sl, i) => Math.min(1.2, expected(st, o, s, moveData(st, active(st, o), i)) / Math.max(1, active(st, s).hp))));
  side.active = keep; side.v = keepV;
  return off - deff;
}
export function aiAction(st, s = ADV) {
  const side = st.sides[s], rng = st.rng, me = active(st, s);
  const moves = legalMoves(st, s);
  if (side.ia === 'simple') {
    const useful = moves.filter(i => i === -1 || scoreMove(st, s, i) > 0.02);
    return { type: 'move', move: rng.pick(useful.length ? useful : moves) };
  }
  // tactique et gardien
  if (side.ia === 'gardien') {
    const heal = side.objets.findIndex(o => st.D.objets[o]?.cat === 'soin');
    if (heal >= 0 && me.hp < maxHp(st.D, me) * 0.3 && rng.chance(0.85)) return { type: 'item', item: side.objets[heal], target: side.active };
  }
  const scored = moves.map(i => ({ i, sc: (i === -1 ? 0.2 : scoreMove(st, s, i)) * (0.9 + rng.next() * 0.2) }));
  scored.sort((a, b) => b.sc - a.sc);
  // changer d'Écho s'il est en danger et qu'un autre s'en sort mieux
  if (st.kind === 'trainer') {
    const here = matchup(st, s, side.active);
    let best = null;
    side.team.forEach((m, i) => { if (canSwitchTo(st, s, i) && m.hp > maxHp(st.D, m) * 0.5) { const v = matchup(st, s, i); if (!best || v > best.v) best = { i, v }; } });
    const pchance = side.ia === 'gardien' ? 0.8 : 0.6;
    if (best && here < -0.5 && best.v > here + 0.6 && scored[0].sc < 0.6 && rng.chance(pchance)) return { type: 'switch', to: best.i };
  }
  return { type: 'move', move: scored[0].i };
}
export function aiReplacement(st, s = ADV) {
  const side = st.sides[s];
  const alive = side.team.map((m, i) => i).filter(i => side.team[i].hp > 0);
  if (!alive.length) return -1;
  if (side.ia === 'simple') return alive[0];
  let best = alive[0], bv = -Infinity;
  for (const i of alive) { const v = matchup(st, s, i); if (v > bv) { bv = v; best = i; } }
  return best;
}

// ------------------------------------------------------------------ résolution d'un tour
// action joueur : {type:'move',move:i} | {type:'switch',to:i} | {type:'item',item,target} | {type:'capture',item} | {type:'run'}
export function resolveTurn(st, act, foeAct) {
  if (st.result || st.needSwitch) throw new Error('Combat terminé ou remplacement attendu');
  const ev = [];
  st.tour++;
  const acts = [act, foeAct || aiAction(st, ADV)];
  for (const s of [MOI, ADV]) { st.sides[s].v.moved = false; st.sides[s].v.peur = false; }

  // 1. fuite, capture, objets, changements (avant les attaques)
  for (const s of [MOI, ADV]) {
    const a = acts[s];
    if (a.type === 'run') { if (doRun(st, ev)) return finish(st, ev, 'run'); }
    else if (a.type === 'capture') { const r = doCapture(st, ev, a.item); if (r) return finish(st, ev, 'caught'); }
    else if (a.type === 'item') doItem(st, ev, s, a.item, a.target);
    else if (a.type === 'switch') doSwitch(st, ev, s, a.to, true);
    if (st.result) return ev;
  }
  // 2. attaques, par priorité puis Vitesse
  const movers = [MOI, ADV].filter(s => acts[s].type === 'move');
  movers.sort((a, b) => {
    const pa = moveData(st, active(st, a), acts[a].move).prio, pb = moveData(st, active(st, b), acts[b].move).prio;
    if (pa !== pb) return pb - pa;
    const sa = effStat(st, a, 'spe'), sb = effStat(st, b, 'spe');
    if (sa !== sb) return sb - sa;
    return st.rng.chance(0.5) ? -1 : 1;
  });
  for (const s of movers) {
    const user = active(st, s);
    if (!user || user.hp <= 0) continue;
    if (acts[s].moverUid && acts[s].moverUid !== user.uid) continue;
    doMove(st, ev, s, acts[s].move);
    st.sides[s].v.moved = true;
    if (resolveFaints(st, ev)) return ev;
  }
  // 3. fin de tour
  endOfTurn(st, ev);
  resolveFaints(st, ev);
  return ev;
}

function finish(st, ev, result) {
  st.result = result;
  ev.push({ t: 'fin', result });
  return ev;
}

function doRun(st, ev) {
  if (st.kind !== 'wild') { ev.push({ t: 'msg', txt: 'Impossible de fuir un combat contre un dresseur !' }); return false; }
  st.tries++;
  const me = active(st, MOI);
  const p = me.talent === 'fuyard' ? 1 : Math.min(1, Math.max(0.25, 0.5 + (effStat(st, MOI, 'spe') - effStat(st, ADV, 'spe')) / (2 * effStat(st, ADV, 'spe')) + 0.15 * (st.tries - 1)));
  if (st.rng.chance(p)) { ev.push({ t: 'msg', txt: 'Tu prends la fuite.' }); return true; }
  ev.push({ t: 'msg', txt: 'Impossible de s\'enfuir !' });
  return false;
}

export function captureChance(st, item) {
  const D = st.D, foe = active(st, ADV), M = maxHp(D, foe), H = foe.hp;
  const rate = D.echos[foe.sp].capture;
  const ball = parseFloat(String(D.objets[item]?.effet || 'capture:1').split(':')[1]) || 1;
  const sb = foe.status ? (['slp', 'frz'].includes(foe.status.k) ? 2 : 1.5) : 1;
  return Math.min(1, ((3 * M - 2 * H) * rate * ball) / (3 * M) / 255 * sb * 1.6);
}
function doCapture(st, ev, item) {
  const foe = active(st, ADV);
  ev.push({ t: 'lanterne', item, txt: `Tu lances une ${st.D.objets[item].nom} !` });
  if (st.kind !== 'wild') { ev.push({ t: 'msg', txt: 'On ne capture pas l\'Écho d\'un dresseur !' }); return false; }
  const p = captureChance(st, item);
  const ps = Math.pow(p, 1 / 3);
  let shakes = 0;
  while (shakes < 3 && st.rng.chance(ps)) shakes++;
  const ok = shakes === 3;
  ev.push({ t: 'capture', shakes, ok, uid: foe.uid, txt: ok ? `${nameOf(st.D, foe)} est capturé !` : ['Raté ! Il s\'est libéré tout de suite.', 'Presque…', 'Si près du but !'][Math.min(2, shakes)] });
  return ok;
}
function doItem(st, ev, s, item, target) {
  const side = st.sides[s], D = st.D, O = D.objets[item], m = side.team[target ?? side.active];
  if (s === ADV) { const k = side.objets.indexOf(item); if (k >= 0) side.objets.splice(k, 1); }
  ev.push({ t: 'objet', side: s, item, txt: s === MOI ? `Tu utilises ${O.nom} sur ${nameOf(D, m)}.` : `${side.nom} utilise ${O.nom} !` });
  if (O.cat === 'soin') {
    const pct = parseInt(O.effet.split(':')[1], 10) || 40, mx = maxHp(D, m);
    const n = Math.min(mx - m.hp, Math.ceil(mx * pct / 100));
    m.hp += n;
    ev.push({ t: 'soin', side: s, uid: m.uid, n, hp: m.hp, txt: `${nameOf(D, m)} récupère ${n} PV.` });
  } else if (O.cat === 'remede') {
    m.status = null; if (target === side.active || target === undefined) side.v.conf = 0;
    ev.push({ t: 'statut', side: s, uid: m.uid, s: null, txt: `${nameOf(D, m)} est guéri.` });
  }
}
function doSwitch(st, ev, s, to, voluntary) {
  const side = st.sides[s], old = active(st, s);
  if (voluntary && old && old.hp > 0) ev.push({ t: 'rappel', side: s, uid: old.uid, txt: s === MOI ? `Reviens, ${nameOf(st.D, old)} !` : `${side.nom} rappelle ${nameOf(st.D, old)}.` });
  side.active = to; side.v = freshVolatile();
  const m = active(st, s);
  if (m.status?.k === 'tox') m.status.n = 1;
  ev.push({ t: 'envoi', side: s, idx: to, uid: m.uid, txt: s === MOI ? `À toi, ${nameOf(st.D, m)} !` : (st.kind === 'wild' ? '' : `${side.nom} envoie ${nameOf(st.D, m)} !`) });
  if (s === ADV) st.seen.add(m.sp);
  noteParticipation(st);
  if (m.talent === 'intimidation') {
    const o = 1 - s;
    ev.push({ t: 'talent', side: s, talent: 'intimidation', txt: `${label(st, s)} intimide l'adversaire !` });
    changeStage(st, ev, o, 'atk', -1);
  }
}
export function forcedSwitch(st, to) {
  if (!st.needSwitch) throw new Error('Aucun remplacement attendu');
  const ev = [];
  st.needSwitch = false;
  st.ko.delete(st.sides[MOI].team[to].uid);
  doSwitch(st, ev, MOI, to, false);
  if (st._pendingFoe != null) { const n = st._pendingFoe; st._pendingFoe = null; doSwitch(st, ev, ADV, n, false); }
  return ev;
}

function changeStage(st, ev, s, k, n) {
  const v = st.sides[s].v, before = v.stages[k];
  v.stages[k] = Math.max(-6, Math.min(6, before + n));
  const d = v.stages[k] - before, who = label(st, s);
  if (d === 0) { ev.push({ t: 'msg', txt: `${STAT_NOM[k]} de ${who} ne peut plus ${n > 0 ? 'monter' : 'baisser'}.` }); return; }
  const mots = Math.abs(d) >= 2 ? (d > 0 ? 'monte beaucoup' : 'baisse beaucoup') : (d > 0 ? 'monte' : 'baisse');
  ev.push({ t: 'stat', side: s, stat: k, n: d, txt: `${STAT_NOM[k]} de ${who} ${mots}.` });
}
function inflict(st, ev, s, k, from) {
  const m = active(st, s);
  const attacker = from != null ? active(st, from) : null;
  if (!statusApplicable(st, s, k, attacker)) return false;
  m.status = { k, n: k === 'slp' ? st.rng.int(1, 3) : 1 };
  ev.push({ t: 'statut', side: s, uid: m.uid, s: k, txt: `${label(st, s)} est ${STATUT_NOM[k]} !` });
  return true;
}

function doMove(st, ev, s, idx) {
  const D = st.D, o = 1 - s, user = active(st, s), v = st.sides[s].v;
  const mv = moveData(st, user, idx);
  const who = label(st, s);
  // empêchements
  if (user.status?.k === 'slp') {
    if (user.status.n-- > 0) { ev.push({ t: 'empeche', side: s, txt: `${who} dort profondément.` }); return; }
    user.status = null; ev.push({ t: 'statut', side: s, uid: user.uid, s: null, txt: `${who} se réveille !` });
  }
  if (user.status?.k === 'frz') {
    if (st.rng.chance(0.2)) { user.status = null; ev.push({ t: 'statut', side: s, uid: user.uid, s: null, txt: `${who} dégèle !` }); }
    else { ev.push({ t: 'empeche', side: s, txt: `${who} est gelé !` }); return; }
  }
  if (v.peur) { ev.push({ t: 'empeche', side: s, txt: `${who} a peur et ne bouge pas !` }); return; }
  if (v.conf > 0) {
    v.conf--;
    if (v.conf === 0) ev.push({ t: 'msg', txt: `${who} n'est plus confus.` });
    else {
      ev.push({ t: 'msg', txt: `${who} est confus…` });
      if (st.rng.chance(0.33)) {
        const A = effStat(st, s, 'atk'), R = effStat(st, s, 'def');
        const dmg = Math.max(1, Math.floor((Math.floor(Math.floor(2 * user.lvl / 5 + 2) * 40 * A / R) / 50 + 2) * (0.85 + st.rng.next() * 0.15)));
        user.hp = Math.max(0, user.hp - dmg);
        ev.push({ t: 'degats', side: s, uid: user.uid, n: dmg, hp: user.hp, eff: 1, txt: `Il se blesse dans sa confusion !` });
        return;
      }
    }
  }
  if (user.status?.k === 'par' && st.rng.chance(0.25)) { ev.push({ t: 'empeche', side: s, txt: `${who} est paralysé ! Il ne peut pas attaquer.` }); return; }

  if (idx >= 0) user.moves[idx].pp--;
  ev.push({ t: 'attaque', side: s, move: idx >= 0 ? user.moves[idx].id : 'lutte', type: mv.type, cat: mv.cat, txt: `${who} utilise ${mv.nom} !` });

  const target = active(st, o);
  const ef = mv.effet;
  const selfOnly = mv.cat === 'statut' && ef && (ef.k === 'soin' || ef.k === 'meteo' || (ef.k === 'stat' && ef.cible === 'soi'));
  // précision
  if (!selfOnly && mv.prec) {
    let acc = mv.prec / 100;
    if (st.meteo?.k === 'brume' && !typesOf(st, user).some(t => t === 'ombre' || t === 'brume') && user.talent !== 'nebrume') acc *= 0.8;
    if (!st.rng.chance(acc)) { ev.push({ t: 'rate', side: s, txt: `${who} rate son attaque !` }); return; }
  }
  if (mv.cat === 'statut') { applyStatusMove(st, ev, s, mv); return; }

  const r = computeDamage(st, s, o, mv);
  if (r.eff === 0) { ev.push({ t: 'msg', txt: `Ça n'affecte pas ${label(st, o)}…` }); return; }
  const dmg = Math.min(target.hp, r.dmg);
  target.hp -= dmg;
  ev.push({ t: 'degats', side: o, uid: target.uid, n: dmg, hp: target.hp, eff: r.eff, crit: r.crit, txt: '' });
  if (r.crit) ev.push({ t: 'msg', txt: 'Coup critique !' });
  if (r.eff > 1) ev.push({ t: 'msg', txt: r.eff >= 4 ? 'C\'est extrêmement efficace !' : 'C\'est très efficace !' });
  else if (r.eff < 1) ev.push({ t: 'msg', txt: 'Ce n\'est pas très efficace…' });

  // effets secondaires
  if (ef && ef.k === 'vol') { const n = Math.min(maxHp(D, user) - user.hp, Math.max(1, Math.floor(dmg * ef.v / 100))); if (n > 0 && user.hp > 0) { user.hp += n; ev.push({ t: 'soin', side: s, uid: user.uid, n, hp: user.hp, txt: `${who} absorbe de l'énergie.` }); } }
  if (ef && ef.k === 'recul') { const n = Math.max(1, Math.floor(dmg * ef.v / 100)); user.hp = Math.max(0, user.hp - n); ev.push({ t: 'degats', side: s, uid: user.uid, n, hp: user.hp, eff: 1, txt: `${who} subit le contrecoup.` }); }
  if (ef && target.hp > 0 && st.rng.chance((ef.chance ?? 100) / 100)) {
    if (ef.k === 'statut') inflict(st, ev, o, ef.s, s);
    else if (ef.k === 'stat') for (const [k, n] of Object.entries(ef.chg)) changeStage(st, ev, ef.cible === 'soi' ? s : o, k, n);
    else if (ef.k === 'peur' && !st.sides[o].v.moved) st.sides[o].v.peur = true;
    else if (ef.k === 'conf' && !st.sides[o].v.conf) { st.sides[o].v.conf = st.rng.int(2, 5); ev.push({ t: 'msg', txt: `${label(st, o)} devient confus !` }); }
  }
  // talents de contact
  if (mv.cat === 'phys' && user.hp > 0) {
    if (target.talent === 'tison' && st.rng.chance(0.3) && statusApplicable(st, s, 'brn')) { ev.push({ t: 'talent', side: o, talent: 'tison', txt: `Le Tison de ${label(st, o)} brûle l'assaillant !` }); inflict(st, ev, s, 'brn', o); }
    if (target.talent === 'epines') { const n = Math.max(1, Math.floor(maxHp(D, user) / 8)); user.hp = Math.max(0, user.hp - n); ev.push({ t: 'degats', side: s, uid: user.uid, n, hp: user.hp, eff: 1, txt: `${who} se blesse sur les Épines !` }); }
  }
  checkBerry(st, ev, o);
  checkBerry(st, ev, s);
}
function applyStatusMove(st, ev, s, mv) {
  const ef = mv.effet, o = 1 - s, user = active(st, s);
  if (!ef) return;
  if (ef.k === 'statut') {
    if (!statusApplicable(st, o, ef.s, user)) ev.push({ t: 'msg', txt: 'Ça n\'a aucun effet.' });
    else inflict(st, ev, o, ef.s, s);
  } else if (ef.k === 'stat') {
    for (const [k, n] of Object.entries(ef.chg)) changeStage(st, ev, ef.cible === 'soi' ? s : o, k, n);
  } else if (ef.k === 'soin') {
    const mx = maxHp(st.D, user), n = Math.min(mx - user.hp, Math.floor(mx * ef.v / 100));
    if (n <= 0) { ev.push({ t: 'msg', txt: 'Ses PV sont déjà au maximum.' }); return; }
    user.hp += n; ev.push({ t: 'soin', side: s, uid: user.uid, n, hp: user.hp, txt: `${label(st, s)} récupère des PV.` });
  } else if (ef.k === 'meteo') {
    if (st.meteo?.perm) { ev.push({ t: 'msg', txt: 'Le temps ne change pas ici.' }); return; }
    st.meteo = { k: ef.m, n: 5 };
    ev.push({ t: 'meteo', k: ef.m, txt: METEO_NOM[ef.m] });
  } else if (ef.k === 'conf') {
    if (st.sides[o].v.conf) { ev.push({ t: 'msg', txt: 'Ça n\'a aucun effet.' }); return; }
    st.sides[o].v.conf = st.rng.int(2, 5); ev.push({ t: 'msg', txt: `${label(st, o)} devient confus !` });
  }
}
function checkBerry(st, ev, s) {
  const m = active(st, s);
  if (!m || m.hp <= 0 || m.item !== 'baie_ronce') return;
  const mx = maxHp(st.D, m);
  if (m.hp > mx / 2) return;
  const n = Math.min(mx - m.hp, Math.floor(mx / 4));
  m.hp += n; m.item = null;
  ev.push({ t: 'soin', side: s, uid: m.uid, n, hp: m.hp, txt: `${label(st, s)} mange sa Baie de ronce et récupère des PV.` });
}

function endOfTurn(st, ev) {
  const D = st.D;
  if (st.meteo) {
    if (st.meteo.k === 'grele') for (const s of [MOI, ADV]) {
      const m = active(st, s); if (!m || m.hp <= 0 || typesOf(st, m).includes('givre')) continue;
      const n = Math.max(1, Math.floor(maxHp(D, m) / 16)); m.hp = Math.max(0, m.hp - n);
      ev.push({ t: 'degats', side: s, uid: m.uid, n, hp: m.hp, eff: 1, txt: `${label(st, s)} est blessé par la grêle.` });
    }
    if (!st.meteo.perm && --st.meteo.n <= 0) { ev.push({ t: 'meteo', k: null, txt: METEO_FIN[st.meteo.k] }); st.meteo = null; }
  }
  for (const s of [MOI, ADV]) {
    const m = active(st, s); if (!m || m.hp <= 0) continue;
    const mx = maxHp(D, m), k = m.status?.k;
    let n = 0, txt = '';
    if (k === 'brn') { n = Math.max(1, Math.floor(mx / 16)); txt = `${label(st, s)} souffre de sa brûlure.`; }
    if (k === 'psn') { n = Math.max(1, Math.floor(mx / 16)); txt = `${label(st, s)} souffre du poison.`; }
    if (k === 'tox') { n = Math.max(1, Math.floor(mx * m.status.n / 16)); m.status.n++; txt = `${label(st, s)} souffre du poison.`; }
    if (n) { m.hp = Math.max(0, m.hp - n); ev.push({ t: 'degats', side: s, uid: m.uid, n, hp: m.hp, eff: 1, txt }); }
    if (m.hp > 0 && m.talent === 'racines' && m.hp < mx) {
      const h = Math.min(mx - m.hp, Math.max(1, Math.floor(mx / 16))); m.hp += h;
      ev.push({ t: 'soin', side: s, uid: m.uid, n: h, hp: m.hp, txt: `Les Racines de ${label(st, s)} le soignent.` });
    }
    checkBerry(st, ev, s);
  }
}

// Gère les K.O. ; renvoie true si le tour doit s'arrêter (fin du combat ou remplacement).
function resolveFaints(st, ev) {
  let stop = false;
  const foe = active(st, ADV), me = active(st, MOI);
  if (foe.hp <= 0 && !st.ko.has(foe.uid)) {
    st.ko.add(foe.uid);
    ev.push({ t: 'ko', side: ADV, uid: foe.uid, txt: `${label(st, ADV, foe)} est K.O. !` });
    awardXp(st, ev, foe);
    const next = aiReplacement(st, ADV);
    if (next < 0) {
      if (st.kind === 'trainer' && st.eclats) ev.push({ t: 'msg', txt: `Tu remportes ${st.eclats} Éclats.` });
      finish(st, ev, 'win'); return true;
    }
    if (me.hp > 0) doSwitch(st, ev, ADV, next, false);
    else st._pendingFoe = next;
    stop = true;
  }
  if (me.hp <= 0 && !st.ko.has(me.uid)) {
    st.ko.add(me.uid);
    ev.push({ t: 'ko', side: MOI, uid: me.uid, txt: `${nameOf(st.D, me)} est K.O. !` });
    me.status = null;
    if (st.sides[MOI].team.some(m => m.hp > 0)) { st.needSwitch = true; ev.push({ t: 'remplacer' }); }
    else { ev.push({ t: 'msg', txt: 'Tous tes Échos sont hors de combat…' }); finish(st, ev, 'lose'); }
    stop = true;
  }
  if (st._pendingFoe != null && !st.needSwitch && !st.result) { const n = st._pendingFoe; st._pendingFoe = null; doSwitch(st, ev, ADV, n, false); }
  return stop;
}
function awardXp(st, ev, foe) {
  const D = st.D, side = st.sides[MOI];
  const uids = st.part.get(foe.uid) || new Set();
  const team = side.team.filter(m => uids.has(m.uid) && m.hp > 0);
  if (!team.length) return;
  const base = D.echos[foe.sp].xp * foe.lvl / 6 * (st.kind === 'trainer' ? 1.5 : 1);
  const share = Math.max(1, Math.floor(base / team.length));
  for (const m of team) {
    let amt = share;
    if (m.lvl >= st.zoneLevel + 5) amt = Math.max(1, Math.floor(amt * 0.2));
    if (m.lvl >= st.cap) { ev.push({ t: 'msg', txt: `${nameOf(D, m)} a atteint le plafond de niveau (${st.cap}). Brise le prochain Sceau pour progresser.` }); continue; }
    ev.push({ t: 'xp', uid: m.uid, n: amt, txt: `${nameOf(D, m)} gagne ${amt} points d'expérience.` });
    for (const e of gainXp(D, m, amt, st.cap)) {
      if (e.t === 'niveau') ev.push({ ...e, txt: `${nameOf(D, m)} passe au niveau ${e.lvl} !` });
      if (e.t === 'apprend') ev.push({ ...e, txt: `${nameOf(D, m)} apprend ${D.attaques[e.move].nom} !` });
      if (e.t === 'propose') { st.learnQueue.push({ uid: m.uid, move: e.move }); ev.push({ ...e, txt: `${nameOf(D, m)} veut apprendre ${D.attaques[e.move].nom}.` }); }
    }
  }
}

// Ordre d'action prévu (pour le bandeau de l'interface)
export function predictedOrder(st) {
  const a = effStat(st, MOI, 'spe'), b = effStat(st, ADV, 'spe');
  return a === b ? 'egal' : a > b ? 'moi' : 'adv';
}
