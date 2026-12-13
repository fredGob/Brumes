// Écran de combat : même déroulé que Pattes d'Aventure (gestes, capture, XP, évolution),
// avec les règles de Brumes. Le moteur (engine/battle.js) produit des événements que cet écran anime.
import { C, $, wait, speedMs, tap, isNight, esc } from './ctx.js';
import { echoImg, typeIcon } from './art.js';
import { sfx, cry, hit, buzz, music } from '../audio.js';
import { speak } from '../voice.js';
import { createBattle, resolveTurn, forcedSwitch, active, legalMoves, canSwitchTo, captureChance, predictedOrder, MOI, ADV, label } from '../engine/battle.js';
import { maxHp, typeEff, calcStats, xpNeed, evolutionReady } from '../engine/creature.js';
import { persist, updateHud, addEcho, useItem, itemCount, levelCap, zoneLevel, hpColor } from './game.js';
import { echoSheet, learnPrompt, evolveScene, closeAll } from './menus.js';
import { blackout, currentMap } from './world.js';
import { say } from './script.js';

const STATUT = { brn: ['BRÛ', '#e0874a'], psn: ['PSN', '#b07ad0'], tox: ['PSN+', '#c060d0'], par: ['PAR', '#e0c040'], frz: ['GEL', '#8ad0e0'], slp: ['SOM', '#a0a0b0'] };
const METEO = { pluie: 'Pluie', canicule: 'Canicule', grele: 'Grêle', brume: 'Brume épaisse' };
const CAT = { phys: 'Physique', spec: 'Spéciale', statut: 'Statut' };
const STG = { atk: 'Atq', def: 'Déf', spa: 'Pui', res: 'Rés', spe: 'Vit' };

let B = null, known = null, log = [];

// ------------------------------------------------------------------ affichage
// Vue affichée : le moteur résout tout le tour d'un coup, l'écran rejoue les changements
// événement par événement (les PV baissent au moment du coup, pas au début du tour).
let view = [null, null], pre = new Map();
function monByUid(uid) { return B.sides[0].team.concat(B.sides[1].team).find(m => m.uid === uid); }
function snapAll() {
  pre = new Map();
  for (const side of B.sides) for (const m of side.team) pre.set(m.uid, { hp: m.hp, status: m.status ? { ...m.status } : null });
  for (const s of [MOI, ADV]) { const m = active(B, s); view[s] = { uid: m.uid, hp: m.hp, lvl: m.lvl, xp: m.xp, status: m.status ? { ...m.status } : null, stages: { ...B.sides[s].v.stages }, conf: B.sides[s].v.conf }; }
}
function viewFor(s, uid) { return view[s] && (uid == null || view[s].uid === uid) ? view[s] : null; }
function hpCard(s) {
  const v = view[s], m = monByUid(v.uid), D = C.D, lvl = v.lvl ?? m.lvl, xp = v.xp ?? m.xp, mx = maxHp(D, { ...m, lvl }), f = Math.min(1, Math.max(0, v.hp) / mx);
  const st = v.status ? `<span class="st" style="background:${STATUT[v.status.k][1]}">${STATUT[v.status.k][0]}</span>` : '';
  const stages = Object.entries(v.stages).filter(([, n]) => n).map(([k, n]) => `${STG[k]} ${n > 0 ? '+' : ''}${n}`).join(' · ');
  const conf = v.conf ? (stages ? ' · ' : '') + 'confus' : '';
  return `<div class="nm"><b>${D.echos[m.sp].nom}${m.irise ? ' ✦' : ''}</b>${D.echos[m.sp].types.map(t => typeIcon(D, t, 16)).join('')}${st}<span class="lv">N. ${lvl}</span></div>`
    + `<div class="hpbar"><div class="bar"><div style="width:${f * 100}%;background:${hpColor(f)}"></div></div></div>`
    + (s === MOI ? `<div class="num">${Math.max(0, v.hp)} / ${mx}</div><div class="bar xpbar"><div style="width:${Math.min(100, xp / xpNeed(lvl) * 100)}%"></div></div>` : '')
    + (stages || conf ? `<div class="stg">${stages}${conf}</div>` : '');
}
function draw() {
  $('hpE').innerHTML = hpCard(ADV);
  $('hpM').innerHTML = view[MOI] ? hpCard(MOI) : '';
  const parts = [];
  if (B.meteo) parts.push(METEO[B.meteo.k] + (B.meteo.perm ? '' : ` (${B.meteo.n})`));
  if (C.G.pris[active(B, ADV).sp]) { const o = predictedOrder(B); parts.push(o === 'moi' ? 'Tu agis en premier' : o === 'adv' ? 'L\'adversaire est plus rapide' : 'Vitesses égales'); }
  $('banner').innerHTML = parts.map(p => `<span>${p}</span>`).join('');
  $('field').className = 'field' + (B.meteo ? ' meteo-' + B.meteo.k : '');
}
function setSpr(s, cls) {
  const m = active(B, s), el = $(s === MOI ? 'sprM' : 'sprE');
  el.className = 'spr' + (cls ? ' ' + cls : '');
  el.innerHTML = m ? echoImg(C.D, m.sp, m.hp <= 0 ? 'ko' : '', m.irise) : '';
}
function anim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
function popup(s, html, cls = '') {
  const f = $('field'), r = f.getBoundingClientRect(), sp = $(s === MOI ? 'sprM' : 'sprE').getBoundingClientRect();
  const d = document.createElement('div'); d.className = 'pop ' + cls; d.innerHTML = html;
  d.style.left = (sp.left - r.left + sp.width / 2) + 'px'; d.style.top = (sp.top - r.top + sp.height * 0.3) + 'px';
  f.appendChild(d); setTimeout(() => d.remove(), 1200);
}

let txtNext = null;
function bsay(t, ms = 1100) {
  if (!t) return Promise.resolve();
  return new Promise(res => {
    const bx = $('btxt');
    log.push(t); if (log.length > 3) log.shift();
    bx.innerHTML = t; bx.classList.add('wait'); $('bact').innerHTML = '';
    const done = () => { txtNext = null; clearTimeout(tm); bx.classList.remove('wait'); res(); };
    const plain = t.replace(/<[^>]+>/g, '');
    const d = speak(t);
    const tm = setTimeout(done, Math.max(speedMs(Math.max(ms + 600, 900 + plain.length * 38)), d ? d + 300 : 0)); txtNext = done;
  });
}
$('battle').addEventListener('pointerdown', e => { if (txtNext && !e.target.closest('button')) txtNext(); });

// appui long sur un Écho : fiche
for (const [id, s] of [['sprM', MOI], ['sprE', ADV]]) {
  let tm = null;
  $(id).parentElement.addEventListener('pointerdown', () => { tm = setTimeout(() => { if (B) echoSheet(active(B, s), { battle: B, side: s, top: true }); }, 450); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $(id).parentElement.addEventListener(ev, () => clearTimeout(tm)));
}

// ------------------------------------------------------------------ événements du moteur
async function play(events) {
  for (const e of events) {
    if (e.t === 'stat' && e.side == null) continue;
    const s = e.side;
    switch (e.t) {
      case 'attaque': {
        const sp = $(s === MOI ? 'sprM' : 'sprE');
        const p = bsay(e.txt, 1000);
        await wait(speedMs(200)); anim(sp, s === MOI ? 'lunge-me' : 'lunge-en');
        await p; break;
      }
      case 'degats': {
        const sp = $(s === MOI ? 'sprM' : 'sprE');
        const v = viewFor(s, e.uid); if (v) v.hp = e.hp;
        anim(sp, 'hit'); hit(e.eff > 1 || e.crit); buzz(s === MOI ? [20, 30, 20] : 15);
        if (e.eff > 1) anim($('field'), 'shake');
        popup(s, '−' + e.n); draw();
        await wait(speedMs(450));
        if (e.txt) await bsay(e.txt, 900);
        break;
      }
      case 'soin': { const v = viewFor(s, e.uid); if (v) v.hp = e.hp; } draw(); popup(s, '+' + e.n, 'heal'); sfx.heal(); await bsay(e.txt, 1000); break;
      case 'statut': { const v = viewFor(s, e.uid); if (v) v.status = e.s ? { k: e.s } : null; } draw(); if (e.s) sfx.status(); await bsay(e.txt, 1000); break;
      case 'stat': if (view[s]) view[s].stages[e.stat] = Math.max(-6, Math.min(6, (view[s].stages[e.stat] || 0) + e.n)); draw(); popup(s, `${STG[e.stat]} ${e.n > 0 ? '▲' : '▼'}`, 'stat'); await bsay(e.txt, 900); break;
      case 'ko': {
        const m = C.G.equipe.concat(B.sides[ADV].team).find(x => x.uid === e.uid);
        if (m) cry(m.sp, C.D.echos[m.sp].stade, true);
        $(s === MOI ? 'sprM' : 'sprE').classList.add('faint'); draw();
        await bsay(e.txt, 1200); break;
      }
      case 'envoi': {
        const p0 = pre.get(e.uid) || {}; const mm = monByUid(e.uid);
        view[s] = { uid: e.uid, hp: p0.hp ?? mm.hp, status: p0.status ?? null, stages: { atk: 0, def: 0, spa: 0, res: 0, spe: 0 }, conf: 0 };
        setSpr(s, 'enter'); draw();
        const m = active(B, s); cry(m.sp, C.D.echos[m.sp].stade);
        await bsay(e.txt, 1000); break;
      }
      case 'rappel': $(s === MOI ? 'sprM' : 'sprE').classList.add('recall'); await bsay(e.txt, 700); break;
      case 'meteo': draw(); await bsay(e.txt, 1100); break;
      case 'xp': { const v = viewFor(MOI, e.uid); if (v) v.xp = (v.xp || 0) + e.n; } draw(); await bsay(e.txt, 900); break;
      case 'niveau': { const v = viewFor(MOI, e.uid), m = monByUid(e.uid); if (v) { v.lvl = e.lvl; v.xp = e.lvl >= m.lvl ? m.xp : 0; v.hp = m.hp; } } sfx.levelUp(); draw(); if (active(B, MOI)?.uid === e.uid) popup(MOI, 'Niveau ' + e.lvl, 'stat'); await bsay(e.txt, 1200); break;
      case 'lanterne': await throwLantern(e); break;
      case 'capture': await captureAnim(e); break;
      case 'fin': case 'remplacer': break;
      default: draw(); await bsay(e.txt, 1000);
    }
  }
  snapAll(); draw();
}
const LANT_SVG = `<svg viewBox="0 0 34 42"><path d="M11 6 q6 -8 12 0" stroke="#1d1a22" stroke-width="2" fill="none"/><path d="M6 10 L9 6 H25 L28 10 Z" fill="#4a4a5a" stroke="#1d1a22" stroke-width="2"/><rect x="6" y="10" width="22" height="24" rx="6" fill="#f0d880" stroke="#1d1a22" stroke-width="2.5"/><circle cx="17" cy="22" r="6" fill="#fff8d8"/><path d="M5 34 H29 L26 39 H8 Z" fill="#4a4a5a" stroke="#1d1a22" stroke-width="2"/></svg>`;
let lantEl = null;
async function throwLantern(e) {
  const f = $('field'), r = f.getBoundingClientRect();
  await bsay(e.txt, 700);
  lantEl = document.createElement('div'); lantEl.className = 'lant'; lantEl.innerHTML = LANT_SVG;
  lantEl.style.left = (r.width * 0.2) + 'px'; lantEl.style.top = (r.height * 0.75) + 'px'; f.appendChild(lantEl);
  await wait(30); lantEl.style.left = (r.width * 0.7) + 'px'; lantEl.style.top = (r.height * 0.32) + 'px';
  await wait(speedMs(480)); $('sprE').classList.add('caught'); lantEl.style.top = (r.height * 0.48) + 'px';
  await wait(speedMs(420));
}
async function captureAnim(e) {
  for (let i = 0; i < e.shakes; i++) { anim(lantEl, 'wig'); sfx.shake(); await wait(speedMs(600)); }
  if (e.ok) { sfx.caught(); buzz([30, 40, 60]); await bsay(e.txt, 1400); lantEl?.remove(); return; }
  lantEl?.remove(); $('sprE').classList.remove('caught'); setSpr(ADV, 'enter');
  await bsay(e.txt, 1000);
}

// ------------------------------------------------------------------ choix du joueur
function effBadge(mv) {
  const foe = active(B, ADV);
  if (mv.cat === 'statut' || !known.has(foe.sp)) return '';
  const e = typeEff(C.D, mv.type, C.D.echos[foe.sp].types);
  if (e === 1) return '';
  const [cls, t] = e >= 4 ? ['x4', '×4'] : e >= 2 ? ['x2', '×2'] : e === 0 ? ['x0', 'aucun effet'] : ['x05', '×½'];
  return `<span class="eff ${cls}">${t}</span>`;
}
function chooseAction() {
  return new Promise(res => {
    const me = active(B, MOI), D = C.D, box = $('bact');
    speak(`Que doit faire ${D.echos[me.sp].nom} ?`);
    $('btxt').innerHTML = `Que doit faire <b>${D.echos[me.sp].nom}</b> ?` + (log.length ? `<span class="log">${log.slice(-2).join(' ')}</span>` : '');
    $('btxt').classList.remove('wait');
    box.innerHTML = '';
    const end = v => { sfx.menu(); box.innerHTML = ''; res(v); };
    const mv = document.createElement('div'); mv.className = 'moves';
    const legal = legalMoves(B, MOI);
    if (legal[0] === -1) {
      const b = document.createElement('button'); b.className = 'mvb'; b.style.setProperty('--c', '#888'); b.style.gridColumn = '1/3';
      b.innerHTML = '<span class="mn">Lutte</span><span class="mi">Plus aucune charge : l\'Écho se débat.</span>';
      tap(b, () => end({ type: 'move', move: -1 })); mv.appendChild(b);
    } else me.moves.forEach((sl, i) => {
      const M = D.attaques[sl.id], b = document.createElement('button');
      b.className = 'mvb'; b.style.setProperty('--c', D.types[M.type].couleur); b.disabled = sl.pp <= 0;
      b.innerHTML = `${effBadge(M)}<span class="mn">${typeIcon(D, M.type, 18)}${M.nom}</span><span class="mi"><span>${CAT[M.cat]}${M.p ? ' · ' + M.p : ''}</span><span class="pp">${sl.pp}/${M.pp}</span></span>`;
      tap(b, () => end({ type: 'move', move: i })); mv.appendChild(b);
    });
    box.appendChild(mv);
    const row = document.createElement('div'); row.className = 'small';
    const lanterns = Object.keys(D.objets).filter(k => D.objets[k].cat === 'lanterne' && itemCount(k) > 0);
    const heals = Object.keys(D.objets).filter(k => ['soin', 'remede'].includes(D.objets[k].cat) && itemCount(k) > 0);
    const opts = [['switch', 'Changer', !C.G.equipe.some((m, i) => canSwitchTo(B, MOI, i))], ['item', 'Objet', !heals.length || B.noItems]];
    if (B.kind === 'wild') { opts.push(['capture', 'Lanterne', !lanterns.length]); opts.push(['run', 'Fuir', false]); }
    for (const [v, lab, dis] of opts) {
      const b = document.createElement('button'); b.className = 'sb'; b.textContent = lab + (v === 'capture' ? ` (${lanterns.reduce((s, k) => s + itemCount(k), 0)})` : ''); b.disabled = !!dis;
      tap(b, async () => {
        if (v === 'run') return end({ type: 'run' });
        if (v === 'switch') { const i = await pickEcho(false); if (i >= 0) end({ type: 'switch', to: i }); else chooseAction().then(res); return; }
        if (v === 'capture') {
          const k = lanterns.length === 1 ? lanterns[0] : await pickItem(lanterns, true);
          if (!k) return chooseAction().then(res);
          useItem(k); return end({ type: 'capture', item: k });
        }
        if (v === 'item') {
          const k = await pickItem(heals); if (!k) return chooseAction().then(res);
          const t = await pickEcho(true, k); if (t < 0) return chooseAction().then(res);
          useItem(k); return end({ type: 'item', item: k, target: t });
        }
      });
      row.appendChild(b);
    }
    box.appendChild(row);
  });
}
function pickItem(list, lantern = false) {
  return new Promise(res => {
    const box = $('bact'), D = C.D; box.innerHTML = '';
    $('btxt').innerHTML = lantern ? 'Quelle Lanterne ?' : 'Quel objet ?';
    const g = document.createElement('div'); g.className = 'grid2';
    for (const k of list) {
      const b = document.createElement('button'); b.className = 'sb';
      const p = lantern ? ` · ${Math.round(captureChance(B, k) * 100)} %` : '';
      b.innerHTML = `${D.objets[k].nom} ×${itemCount(k)}<small class="muted">${p}</small>`;
      tap(b, () => res(k)); g.appendChild(b);
    }
    const back = document.createElement('button'); back.className = 'sb'; back.textContent = 'Retour'; tap(back, () => res(null)); g.appendChild(back);
    box.appendChild(g);
  });
}
function pickEcho(forItem, item, forced = false) {
  return new Promise(res => {
    const box = $('bact'), D = C.D; box.innerHTML = '';
    $('btxt').innerHTML = forced ? 'Choisis le prochain Écho.' : forItem ? `${D.objets[item].nom} : sur quel Écho ?` : 'Quel Écho envoyer ?';
    $('btxt').classList.remove('wait');
    setTimeout(() => {
      const grid = document.createElement('div'); grid.className = 'swgrid';
      C.G.equipe.forEach((m, i) => {
        const f = Math.max(0, m.hp) / maxHp(D, m), b = document.createElement('button');
        b.className = 'swc' + (i === B.sides[MOI].active ? ' cur' : '');
        const ok = forItem ? (m.hp > 0 && (D.objets[item].cat === 'remede' ? !!m.status : m.hp < maxHp(D, m))) : canSwitchTo(B, MOI, i);
        b.disabled = !ok;
        b.innerHTML = `<div class="sp">${echoImg(D, m.sp, m.hp <= 0 ? 'ko' : '', m.irise)}</div>${D.echos[m.sp].nom}<div class="bar"><div style="width:${f * 100}%;background:${hpColor(f)}"></div></div>`;
        tap(b, () => res(i)); grid.appendChild(b);
      });
      box.appendChild(grid);
      if (!forced) { const c = document.createElement('button'); c.className = 'sb'; c.textContent = 'Retour'; tap(c, () => res(-1)); box.appendChild(c); }
    }, 150);
  });
}

// ------------------------------------------------------------------ combat complet
// opt = { kind:'wild'|'trainer', foe:[Échos], nom, ia, objets, eclats, ambiance }
export async function startBattle(opt) {
  const D = C.D;
  C.busy = true;
  closeAll();
  music.play(opt.boss ? 'gardien' : 'combat');
  $('toast').classList.remove('on');
  $('flash').classList.remove('go'); void $('flash').offsetWidth; $('flash').classList.add('go'); sfx.encounter();
  await wait(550);
  if (!C.G.equipe.some(m => m.hp > 0)) { C.busy = false; return 'lose'; }
  B = createBattle({ D, kind: opt.kind, rng: C.rng, player: { team: C.G.equipe }, foe: { team: opt.foe, nom: opt.nom, ia: opt.ia, objets: opt.objets }, zoneLevel: zoneLevel(), cap: levelCap(), eclats: opt.eclats || 0, meteo: opt.meteo, noItems: !!opt.noItems });
  known = new Set(Object.keys(C.G.vus));
  log = [];
  const bt = $('battle');
  bt.className = 'full on ' + (opt.ambiance || '') + (isNight() ? ' nuit' : '') + (C.reglages.vitesse !== 1 ? ' fast' : '');
  snapAll();
  $('bact').innerHTML = ''; setSpr(ADV, 'enter'); setSpr(MOI, 'enter'); draw();
  cry(active(B, ADV).sp, D.echos[active(B, ADV).sp].stade);
  let result = null;
  try {
    const foe = active(B, ADV);
    if (opt.kind === 'wild') await bsay(`Un ${D.echos[foe.sp].nom}${foe.irise ? ' irisé' : ''} sauvage surgit de la brume !`, 1300);
    else { await bsay(`${opt.nom} veut se battre !`, 1100); await bsay(`${opt.nom} envoie ${D.echos[foe.sp].nom} !`, 1000); }
    await bsay(`À toi, ${D.echos[active(B, MOI).sp].nom} !`, 900);
    let guard = 0;
    while (!B.result && guard++ < 500) {
      if (B.needSwitch) { const i = await pickEcho(false, null, true); snapAll(); await play(forcedSwitch(B, i)); continue; }
      const act = await chooseAction();
      snapAll();
      await play(resolveTurn(B, act));
    }
    result = B.result || 'run';
  } catch (e) { console.error(e); result = 'run'; }
  // après le combat
  for (const sp of B.seen) C.G.vus[sp] = 1;
  if (result === 'caught') {
    const m = active(B, ADV); m.status = null;
    const where = addEcho(m);
    if (where === 'reserve') await bsay(`Ton équipe est complète : ${D.echos[m.sp].nom} rejoint la réserve.`, 1600);
  }
  if (result === 'win' && opt.kind === 'trainer') { C.G.eclats += opt.eclats || 0; sfx.victory(); }
  // Veille : soigne l'équipe en fin de combat
  if (result !== 'lose') for (const m of C.G.equipe) if (m.talent === 'veille' && m.hp > 0) {
    for (const o of C.G.equipe) if (o.hp > 0) o.hp = Math.min(maxHp(D, o), o.hp + Math.floor(maxHp(D, o) / 8));
    await bsay(`La Veille de ${D.echos[m.sp].nom} apaise l'équipe.`, 1100); break;
  }
  bt.classList.remove('on'); $('bact').innerHTML = '';
  music.play(currentMap()?.musique || 'vallee');
  for (const q of B.learnQueue) { const m = C.G.equipe.find(x => x.uid === q.uid); if (m) await learnPrompt(m, q.move); }
  if (result !== 'lose') for (const m of C.G.equipe) { const to = evolutionReady(D, m); if (to) await evolveScene(m, to); }
  updateHud(); persist(true);
  B = null; C.busy = false;
  if (result === 'lose') await blackout();
  return result;
}

export async function trainerBattle(id) {
  const D = C.D, T = D.monde.dresseurs[id];
  const { newEcho } = await import('../engine/creature.js');
  // mode Éprouvant : Gardiens au potentiel maximal, un objet de plus, pas d'objet de soin pour le joueur
  const dur = T.gardien && C.G.mode === 'eprouvant';
  const pot = T.gardien ? (dur ? [3, 3, 3, 3, 3, 3] : [1, 1, 1, 1, 1, 1]) : undefined;
  const team = T.equipe.map(([sp, lvl, talent]) => newEcho(D, sp, lvl, C.rng, { talent, pot, irise: false }));
  const objets = (T.objets || []).concat(dur ? ['grand_baume'] : []);
  const r = await startBattle({ kind: 'trainer', foe: team, nom: T.nom, ia: dur ? 'gardien' : T.ia, objets, eclats: C.G.dresseurs[id] ? 0 : T.eclats, ambiance: T.gardien ? 'sanctuaire' : (currentMap()?.ambiance || ''), meteo: T.gardien ? T.meteo : (T.meteo || currentMap()?.meteo), boss: !!T.gardien, noItems: dur });
  if (r === 'win') {
    C.G.dresseurs[id] = 1; persist(true);
    await say(T.victoire, T.nom);
  }
  return r;
}
export { esc };
