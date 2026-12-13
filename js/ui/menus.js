// Menus : équipe, fiche d'Écho, encyclopédie, sac, journal, réglages, boutique, réserve,
// choix du premier Écho, apprentissage, évolution, export de la partie.
import { C, $, wait, tap, toast, esc } from './ctx.js';
import { echoImg, typeIcon, typeChip } from './art.js';
import { sfx, cry, music } from '../audio.js';
import { currentMap } from './world.js';
import { speak, voiceAvailable, hasFrenchVoice } from '../voice.js';
import { calcStats, maxHp, xpNeed, STATS, STAT_NOM, evolutionReady, evolve, newEcho, moveSlot, typeEff } from '../engine/creature.js';
import { persist, updateHud, addItem, useItem, itemCount, priceOf, healAll, hpColor, typesHtml, FACTIONS, SAC_MAX_SOIN } from './game.js';
import { exportCode, importCode, storeSettings, saveSlot } from '../save.js';

// ------------------------------------------------------------------ panneaux
export function openPanel(html, { top = false, close = true, keep = false } = {}) {
  const ov = $(top ? 'ov2' : 'ov'), p = $(top ? 'panel2' : 'panel'), y = p.scrollTop, was = ov.classList.contains('on');
  p.innerHTML = (close ? '<button class="xbtn" data-x aria-label="Fermer">✕</button>' : '') + html;
  ov.classList.add('on'); p.scrollTop = keep && was ? y : 0;
  const x = p.querySelector('[data-x]'); if (x) tap(x, () => { sfx.menu(); closePanel(top); });
  return p;
}
export function closePanel(top = false) {
  $(top ? 'ov2' : 'ov').classList.remove('on');
  const r = top ? panelClosed2 : panelClosed; if (top) panelClosed2 = null; else panelClosed = null; if (r) r();
}
let panelClosed = null, panelClosed2 = null;
export function whenClosed(top = false) { return new Promise(r => { if (top) panelClosed2 = r; else panelClosed = r; }); }
export function closeAll() { closePanel(true); closePanel(false); }
function bind(p, sel, fn) { p.querySelectorAll(sel).forEach(el => tap(el, () => fn(el))); }

// choix pour les scripts
export function choice(question, options) {
  return new Promise(res => {
    const p = openPanel(`<h3>${question}</h3><div style="display:flex;flex-direction:column;gap:8px">${options.map((o, i) => `<button class="btn${i === 0 ? '' : ''}" data-i="${i}">${o}</button>`).join('')}</div>`, { close: false, top: true });
    speak(question + '. ' + options.map((o, i) => (options.length > 1 ? ['Premier choix', 'Deuxième choix', 'Troisième choix', 'Quatrième choix', 'Cinquième choix', 'Sixième choix'][i] + ' : ' : '') + o).join('. '));
    bind(p, '[data-i]', el => { sfx.menu(); closePanel(true); res(+el.dataset.i); });
  });
}
export function confirmBox(q, yes = 'Oui', no = 'Non') { return choice(q, [yes, no]).then(i => i === 0); }

// ------------------------------------------------------------------ fiche d'un Écho
function stars(n) { return '★'.repeat(n) + '☆'.repeat(3 - n); }
export function echoSheet(m, { battle = null, side = 0, top = false, actions = null } = {}) {
  const D = C.D, S = D.echos[m.sp], st = calcStats(D, m), mine = side === 0, full = mine || C.G.pris[m.sp];
  const N = D.natures[m.nature], mx = maxHp(D, m), f = Math.max(0, m.hp) / mx;
  const v = battle ? battle.sides[side].v : null;
  const rows = STATS.map((k, i) => {
    const nat = k !== 'hp' && N && (N.plus === k ? ' ▲' : N.moins === k ? ' ▼' : '');
    const stg = v && v.stages[k] ? ` <span class="muted">(${v.stages[k] > 0 ? '+' : ''}${v.stages[k]})</span>` : '';
    return `<tr><td>${STAT_NOM[k]}${nat || ''}${stg}</td><td>${mine ? `<span class="stars">${stars(m.pot[i])}</span>` : ''}</td><td>${mine ? st[k] : '?'}</td></tr>`;
  }).join('');
  const T = D.talents[m.talent];
  const moves = mine ? `<div class="mvl">${m.moves.map(sl => { const M = D.attaques[sl.id]; return `<div class="mv">${typeIcon(D, M.type, 16)} ${M.nom}<small>${D.types[M.type].nom} · ${M.cat === 'phys' ? 'Physique' : M.cat === 'spec' ? 'Spéciale' : 'Statut'}${M.p ? ' · ' + M.p : ''} · ${sl.pp}/${M.pp}</small><small>${M.desc}</small></div>`; }).join('')}</div>` : '';
  const item = m.item ? D.objets[m.item].nom : 'aucun';
  const html = (actions ? '<div class="actbar"><div class="actbtns" id="shAct"></div></div>' : '') + `<h3>${S.nom}${m.irise ? ' ✦ irisé' : ''} <span class="muted" style="font-size:15px">N. ${m.lvl}</span></h3>
    <div style="display:flex;gap:10px;align-items:center"><div style="width:120px;height:120px;flex:none">${echoImg(D, m.sp, m.hp <= 0 ? 'ko' : '', m.irise)}</div>
    <div style="flex:1;text-align:left;font-size:14px">${S.types.map(t => typeChip(D, t)).join('')}<div class="muted" style="margin-top:4px">${S.role}</div>
    ${mine ? `<div>PV ${Math.max(0, m.hp)} / ${mx}</div><div class="bar"><div style="width:${f * 100}%;background:${hpColor(f)}"></div></div><div class="muted" style="margin-top:4px">XP ${m.xp} / ${xpNeed(m.lvl)}</div>` : ''}
    ${m.status ? `<div>Statut : ${{ brn: 'brûlé', psn: 'empoisonné', tox: 'gravement empoisonné', par: 'paralysé', frz: 'gelé', slp: 'endormi' }[m.status.k]}</div>` : ''}</div></div>
    ${full ? `<p style="text-align:left;margin:8px 0 0"><b>${T.nom}</b> : ${T.desc}</p>` : '<p class="muted">Talent inconnu : capture cette espèce pour en savoir plus.</p>'}
    ${mine ? `<p style="text-align:left;margin:4px 0" class="muted">Tempérament ${N.nom} (+10 % ${STAT_NOM[N.plus]}, −10 % ${STAT_NOM[N.moins]}) · Objet tenu : ${item}</p>` : ''}
    <table class="stbl">${rows}</table>${moves}`;
  const p = openPanel(html, { top });
  speak(`${S.nom}, niveau ${m.lvl}. ${S.desc || ''}`);
  if (actions) { const box = p.querySelector('#shAct'); for (const [lab, fn, cls] of actions) { const b = document.createElement('button'); b.className = 'btn small ' + (cls || ''); b.textContent = lab; tap(b, fn); box.appendChild(b); } }
  return p;
}

// ------------------------------------------------------------------ équipe
export function teamScreen() {
  const D = C.D;
  const card = (m, i) => {
    const mx = maxHp(D, m), f = Math.max(0, m.hp) / mx;
    return `<button class="card ${i === 0 ? 'lead' : ''} ${m.hp <= 0 ? 'ko' : ''}" data-i="${i}"><div class="sp">${echoImg(D, m.sp, m.hp <= 0 ? 'ko' : '', m.irise)}</div><div class="inf">
      <b>${D.echos[m.sp].nom}</b> ${typesHtml(m.sp, 14)} <small>N. ${m.lvl}</small>
      <div class="bar"><div style="width:${f * 100}%;background:${hpColor(f)}"></div></div>
      <small>${Math.max(0, m.hp)}/${mx} PV${m.status ? ' · ' + m.status.k.toUpperCase() : ''}${m.item ? ' · ' + D.objets[m.item].nom : ''}</small></div>${i === 0 ? '<span class="tag2">en tête</span>' : ''}</button>`;
  };
  const p = openPanel(`<h3>Équipe</h3>${C.G.equipe.map(card).join('') || '<p class="muted">Aucun Écho pour l\'instant.</p>'}<p class="muted" style="font-size:13px">Touche un Écho pour sa fiche. La réserve n'est accessible qu'aux haltes.</p>`);
  bind(p, '.card', el => {
    const i = +el.dataset.i, m = C.G.equipe[i];
    const acts = [];
    if (i > 0) acts.push(['Mettre en tête', () => { C.G.equipe.splice(i, 1); C.G.equipe.unshift(m); persist(); teamScreen(); }]);
    if (i > 0) acts.push(['Monter', () => { [C.G.equipe[i - 1], C.G.equipe[i]] = [C.G.equipe[i], C.G.equipe[i - 1]]; persist(); teamScreen(); }]);
    if (m.item) acts.push(['Retirer l\'objet', () => { addItem(m.item, 1); m.item = null; persist(); toast('Objet rangé dans le sac.'); teamScreen(); }]);
    acts.push(['Retour', () => teamScreen()]);
    echoSheet(m, { actions: acts });
  });
}

// ------------------------------------------------------------------ réserve (aux haltes)
export async function reserveScreen(direct = false) {
  if (!direct) { const ok = await confirmBox('Gérer ta réserve d\'Échos ?', 'Ouvrir la réserve', 'Plus tard'); if (!ok) return; }
  const D = C.D;
  let sel = null; // {from:'e'|'r', i}
  const draw = () => {
    const card = (m, i, k) => `<button class="card ${sel && sel.from === k && sel.i === i ? 'sel' : ''}" data-k="${k}" data-i="${i}"><div class="sp">${echoImg(D, m.sp, '', m.irise)}</div><div class="inf"><b>${D.echos[m.sp].nom}</b> ${typesHtml(m.sp, 14)} <small>N. ${m.lvl} · ${'★'.repeat(m.pot.reduce((a, b) => a + b, 0) > 9 ? 3 : m.pot.reduce((a, b) => a + b, 0) > 5 ? 2 : 1)}</small></div></button>`;
    const cur = sel ? (sel.from === 'e' ? C.G.equipe : C.G.reserve)[sel.i] : null;
    const p = openPanel(`<h3>Réserve</h3>
      <div class="actbar"><div class="actsel">${cur ? `Sélection : <b>${D.echos[cur.sp].nom}</b>` : 'Touche un Écho pour le sélectionner.'}</div><div class="actbtns"><button class="btn small" id="rAdd" ${sel && sel.from === 'r' && C.G.equipe.length < 6 ? '' : 'disabled'}>Ajouter</button><button class="btn small" id="rDep" ${sel && sel.from === 'e' && C.G.equipe.length > 1 ? '' : 'disabled'}>Déposer</button><button class="btn small" id="rFiche" ${sel ? '' : 'disabled'}>Fiche</button></div></div>
      <p class="muted" style="font-size:14px;margin:0">Touche un Écho de l'équipe puis un de la réserve pour les échanger.</p>
      <div class="sect">Équipe (${C.G.equipe.length}/6)</div>${C.G.equipe.map((m, i) => card(m, i, 'e')).join('')}
      <div class="sect">Réserve (${C.G.reserve.length})</div>${C.G.reserve.map((m, i) => card(m, i, 'r')).join('') || '<p class="muted">Vide.</p>'}
`, { keep: true });
    bind(p, '.card', el => {
      const k = el.dataset.k, i = +el.dataset.i;
      if (sel && sel.from !== k) {
        const a = sel.from === 'e' ? sel.i : i, b = sel.from === 'r' ? sel.i : i;
        [C.G.equipe[a], C.G.reserve[b]] = [C.G.reserve[b], C.G.equipe[a]]; sel = null; sfx.menu(); persist();
      } else sel = sel && sel.i === i && sel.from === k ? null : { from: k, i };
      draw();
    });
    tap(p.querySelector('#rAdd'), () => { C.G.equipe.push(C.G.reserve.splice(sel.i, 1)[0]); sel = null; persist(); draw(); });
    tap(p.querySelector('#rDep'), () => { C.G.reserve.push(C.G.equipe.splice(sel.i, 1)[0]); sel = null; persist(); draw(); });
    tap(p.querySelector('#rFiche'), () => { const m = (sel.from === 'e' ? C.G.equipe : C.G.reserve)[sel.i]; echoSheet(m, { top: true }); });
  };
  draw();
  await whenClosed();
}

// ------------------------------------------------------------------ encyclopédie
const where = sp => {
  const out = [];
  for (const [id, c] of Object.entries(C.D.monde.cartes)) for (const [k, z] of Object.entries(c.rencontres || {})) if (z.table.some(e => e[0] === sp)) {
    const e = z.table.find(e => e[0] === sp); out.push(`${c.nom} (${k === 'roseaux' ? 'roseaux' : 'hautes herbes'}${e[2] === 'nuit' ? ', la nuit' : ''})`);
  }
  return out;
};
function lineage(sp) {
  const D = C.D; let root = sp, guard = 0;
  while (guard++ < 5) { const prev = Object.keys(D.echos).find(k => D.echos[k].evo?.vers === root); if (!prev) break; root = prev; }
  const chain = [root]; let cur = root; while (D.echos[cur].evo) { cur = D.echos[cur].evo.vers; chain.push(cur); }
  return chain;
}
const EVO_TXT = e => e.mode === 'niveau' ? `niveau ${e.val}` : e.mode === 'objet' ? C.D.objets[e.val].nom : e.mode === 'lien' ? 'lien maximal' : 'la nuit';
export function dexScreen(filter = null) {
  const D = C.D, list = D.ordre.filter(sp => !filter || D.echos[sp].types.includes(filter));
  const nc = Object.keys(C.G.pris).length, nv = Object.keys(C.G.vus).length;
  const p = openPanel(`<h3>Encyclopédie</h3><p class="muted" style="margin:0 0 8px;font-size:14px">${nv} vus · ${nc} capturés sur ${D.ordre.length}</p>
    <div class="filters">${Object.keys(D.types).map(t => `<button data-t="${t}" class="${filter === t ? 'on' : ''}">${typeIcon(D, t, 24)}</button>`).join('')}</div>
    <div class="dex">${list.map(sp => { const c = C.G.pris[sp], v = C.G.vus[sp], i = D.ordre.indexOf(sp) + 1; return `<button class="dexc ${c ? '' : v ? 'seen' : 'unk'}" data-s="${sp}"><div class="sp">${echoImg(D, sp)}</div>${String(i).padStart(3, '0')} ${c || v ? D.echos[sp].nom : '???'}</button>`; }).join('')}</div>`);
  bind(p, '[data-t]', el => dexScreen(filter === el.dataset.t ? null : el.dataset.t));
  bind(p, '.dexc', el => {
    const sp = el.dataset.s, S = D.echos[sp], c = C.G.pris[sp];
    if (!C.G.vus[sp] && !c) return;
    const ch = lineage(sp);
    const lin = ch.length > 1 ? ch.map((s, k) => `${C.G.vus[s] || C.G.pris[s] ? D.echos[s].nom : '???'}${D.echos[s].evo && k < ch.length - 1 ? ` <span class="muted">(${EVO_TXT(D.echos[s].evo)})</span> →` : ''}`).join(' ') : 'Ne évolue pas.';
    const w = where(sp);
    openPanel(`<h3>${S.nom}</h3><div style="width:150px;margin:0 auto;${c ? '' : 'filter:grayscale(1) opacity(.6)'}">${echoImg(D, sp)}</div>
      <p>${S.types.map(t => typeChip(D, t)).join('')} <span class="muted">${S.role}</span></p>
      ${c ? `<p style="text-align:left">${S.desc}</p><p style="text-align:left;font-size:14px"><b>Lignée</b> : ${lin}</p><p style="text-align:left;font-size:14px"><b>Talents possibles</b> : ${S.talents.map(t => D.talents[t].nom).join(', ')}</p>` : '<p class="muted">Vu, pas encore capturé.</p>'}
      <p style="text-align:left;font-size:14px"><b>Où le trouver</b> : ${w.length ? w.join(' ; ') : 'inconnu'}</p>
      <div class="row"><button class="btn small" id="dBack">Retour</button></div>`, { top: true });
    speak(c ? `${S.nom}. ${S.desc}` : S.nom);
    tap($('panel2').querySelector('#dBack'), () => closePanel(true));
  });
}

// ------------------------------------------------------------------ table des types
export function typeTable() {
  const D = C.D, ts = Object.keys(D.types);
  const rows = ts.map(a => `<tr><td>${typeIcon(D, a, 20)}</td><td style="text-align:left">${ts.filter(d => D.table[a][d] === 2).map(d => typeIcon(D, d, 18)).join('') || '—'}</td><td style="text-align:left">${ts.filter(d => D.table[a][d] === 0.5).map(d => typeIcon(D, d, 18)).join('') || '—'}</td><td style="text-align:left">${ts.filter(d => D.table[a][d] === 0).map(d => typeIcon(D, d, 18)).join('') || '—'}</td></tr>`).join('');
  openPanel(`<h3>Table des types</h3><table class="stbl"><tr class="muted"><td>Attaque</td><td>×2</td><td>×½</td><td>×0</td></tr>${rows}</table>
    <p class="muted" style="font-size:13px">${ts.map(t => `${typeIcon(D, t, 14)} ${D.types[t].nom}`).join(' · ')}</p>`, { top: true });
}

// ------------------------------------------------------------------ sac
export function bagScreen() {
  const D = C.D;
  const cats = [['soin', 'Soins'], ['remede', 'Remèdes'], ['lanterne', 'Lanternes'], ['tenu', 'Objets à tenir'], ['evolution', 'Objets d\'évolution'], ['quete', 'Objets de quête']];
  const html = cats.map(([c, nom]) => {
    const it = Object.keys(C.G.sac).filter(k => D.objets[k].cat === c && C.G.sac[k] > 0);
    if (!it.length) return '';
    return `<div class="sect">${nom}</div>` + it.map(k => `<button class="item" data-k="${k}"><div class="inf">${D.objets[k].nom}<small>${D.objets[k].desc}</small></div><span class="n">×${C.G.sac[k]}${c === 'soin' ? ' / ' + SAC_MAX_SOIN : ''}</span></button>`).join('');
  }).join('');
  const p = openPanel(`<h3>Sac</h3><p class="muted" style="margin:0;font-size:14px">${C.G.eclats.toLocaleString('fr-FR')} Éclats</p>${html || '<p class="muted">Ton sac est vide.</p>'}
    <div class="sect">Menu</div><div class="grid2"><button class="btn small" id="mDex">Encyclopédie</button><button class="btn small" id="mTypes">Table des types</button><button class="btn small" id="mJournal">Journal</button><button class="btn small" id="mReg">Réglages</button></div>`);
  tap(p.querySelector('#mDex'), () => dexScreen());
  tap(p.querySelector('#mTypes'), () => typeTable());
  tap(p.querySelector('#mJournal'), () => journalScreen());
  tap(p.querySelector('#mReg'), () => settingsScreen());
  bind(p, '.item', el => useFromBag(el.dataset.k));
}
async function pickTeam(title, okFn) {
  const D = C.D;
  return new Promise(res => {
    const p = openPanel(`<h3>${title}</h3>${C.G.equipe.map((m, i) => { const mx = maxHp(D, m), f = Math.max(0, m.hp) / mx, ok = okFn(m); return `<button class="card ${ok ? '' : 'ko'}" data-i="${i}" ${ok ? '' : 'disabled'}><div class="sp">${echoImg(D, m.sp, '', m.irise)}</div><div class="inf"><b>${D.echos[m.sp].nom}</b> <small>N. ${m.lvl}</small><div class="bar"><div style="width:${f * 100}%;background:${hpColor(f)}"></div></div><small>${Math.max(0, m.hp)}/${mx}${m.item ? ' · tient ' + D.objets[m.item].nom : ''}</small></div></button>`; }).join('')}`, { top: true });
    bind(p, '.card', el => { closePanel(true); res(C.G.equipe[+el.dataset.i]); });
    whenClosed(true).then(() => res(null));
  });
}
async function useFromBag(k) {
  const D = C.D, O = D.objets[k];
  if (O.cat === 'lanterne') { toast('Les Lanternes s\'utilisent en combat, contre un Écho sauvage.'); return; }
  if (O.cat === 'quete') { toast(O.desc); return; }
  if (O.cat === 'soin') {
    const m = await pickTeam(`${O.nom} : sur quel Écho ?`, m => m.hp > 0 && m.hp < maxHp(D, m)); if (!m) return;
    const mx = maxHp(D, m), n = Math.min(mx - m.hp, Math.ceil(mx * parseInt(O.effet.split(':')[1], 10) / 100));
    useItem(k); m.hp += n; sfx.heal(); toast(`${D.echos[m.sp].nom} récupère ${n} PV.`);
  } else if (O.cat === 'remede') {
    const m = await pickTeam(`${O.nom} : sur quel Écho ?`, m => !!m.status); if (!m) return;
    useItem(k); m.status = null; sfx.heal(); toast(`${D.echos[m.sp].nom} est guéri.`);
  } else if (O.cat === 'tenu') {
    const m = await pickTeam(`Qui tiendra ${O.nom} ?`, () => true); if (!m) return;
    useItem(k); if (m.item) addItem(m.item, 1); m.item = k; toast(`${D.echos[m.sp].nom} tient ${O.nom}.`);
  } else if (O.cat === 'evolution') {
    const m = await pickTeam(`${O.nom} : sur quel Écho ?`, m => evolutionReady(D, m, { objet: k })); if (!m) return;
    useItem(k); closeAll(); await evolveScene(m, evolutionReady(D, m, { objet: k }));
  }
  persist(); bagScreen();
}

// ------------------------------------------------------------------ journal
export function journalScreen() {
  const D = C.D, q = Object.entries(C.G.quetes);
  const act = q.filter(([, s]) => s === 'active'), done = q.filter(([, s]) => s === 'done');
  const txt = id => D.monde.quetes[id] || id;
  const rep = Object.entries(FACTIONS).map(([k, n]) => { const v = C.G.rep[k] || 0; return `<tr><td>${n}</td><td>${'▮'.repeat(v + 3)}${'▯'.repeat(3 - v)}</td><td>${v > 0 ? '+' : ''}${v}</td></tr>`; }).join('');
  const t = Math.floor((C.G.temps || 0) / 60);
  openPanel(`<h3>Journal</h3><div class="sect">En cours</div>${act.map(([id]) => `<div class="q">${txt(id)}</div>`).join('') || '<p class="muted">Rien pour le moment.</p>'}
    ${done.length ? `<div class="sect">Terminées</div>${done.map(([id]) => `<div class="q done">${txt(id)}</div>`).join('')}` : ''}
    <div class="sect">Réputation</div><table class="stbl">${rep}</table>
    <p class="muted" style="font-size:13px">Temps de jeu : ${Math.floor(t / 60)} h ${String(t % 60).padStart(2, '0')} · Mode ${C.G.mode === 'eprouvant' ? 'Éprouvant' : 'Normal'}</p>`);
}

// ------------------------------------------------------------------ réglages, export
export function settingsScreen() {
  const R = C.reglages;
  const p = openPanel(`<h3>Réglages</h3>
    <button class="toggle" data-set="son"><span>Bruitages</span><span class="sw ${R.son ? 'on' : ''}"></span></button>
    <button class="toggle" data-set="lecture"><span>Lecture à voix haute</span><span class="sw ${R.lecture ? 'on' : ''}"></span></button>
    <button class="toggle" data-set="musique"><span>Musique</span><span class="sw ${R.musique !== false ? 'on' : ''}"></span></button>
    <button class="toggle" data-set="vibration"><span>Vibrations</span><span class="sw ${R.vibration ? 'on' : ''}"></span></button>
    <div class="toggle"><span>Animations de combat</span><span class="seg">${[[1, '×1'], [2, '×2'], [0, 'Instant']].map(([v, l]) => `<button data-v="${v}" class="${R.vitesse === v ? 'on' : ''}">${l}</button>`).join('')}</span></div>
    <div class="toggle"><span>Taille du texte</span><span class="seg">${[[0.9, 'A−'], [1, 'A'], [1.15, 'A+']].map(([v, l]) => `<button data-f="${v}" class="${R.taille === v ? 'on' : ''}">${l}</button>`).join('')}</span></div>
    <div class="sect">Partie</div>
    ${C.G.mode === 'eprouvant' ? '<p class="muted" style="font-size:13px">Mode Éprouvant. Tu peux passer en Normal, mais tu ne pourras plus revenir en arrière.</p><button class="btn small" id="sNorm" style="width:100%;margin-bottom:8px">Passer en mode Normal</button>' : ''}
    <div class="grid2"><button class="btn small" id="sExp">Exporter la partie</button><button class="btn small" id="sImp">Importer une partie</button><button class="btn small" id="sTitre">Écran titre</button></div>`);
  bind(p, '[data-set]', el => { const k = el.dataset.set; R[k] = k === 'musique' ? R[k] === false : !R[k]; storeSettings(R); if (k === 'lecture' && R.lecture) { if (!voiceAvailable() || !hasFrenchVoice()) toast('Aucune voix française trouvée sur cet appareil. Installe une voix dans les réglages du téléphone (synthèse vocale).'); else speak('La lecture à voix haute est activée.'); }
    if (k === 'musique' || k === 'son') { music.stop(); if (R.son && R.musique !== false) music.play(currentMap()?.musique || 'vallee'); } settingsScreen(); });
  bind(p, '[data-v]', el => { R.vitesse = +el.dataset.v; storeSettings(R); settingsScreen(); });
  bind(p, '[data-f]', el => { R.taille = +el.dataset.f; storeSettings(R); applyFont(); settingsScreen(); });
  const sn = p.querySelector('#sNorm'); if (sn) tap(sn, async () => { if (await confirmBox('Passer définitivement en mode Normal ?', 'Passer en Normal', 'Annuler')) { C.G.mode = 'normal'; persist(true); settingsScreen(); } });
  tap(p.querySelector('#sExp'), () => exportScreen());
  tap(p.querySelector('#sImp'), () => importScreen(C.G.slot));
  tap(p.querySelector('#sTitre'), async () => { await persist(true); location.reload(); });
}
export function applyFont() { document.documentElement.style.setProperty('--fs', C.reglages.taille || 1); }
export function exportScreen() {
  const code = exportCode(C.G), nm = 'brumes-partie-' + new Date().toISOString().slice(0, 10) + '.txt';
  const p = openPanel(`<h3>Exporter</h3><p>Ce fichier ou ce code permet de reprendre la partie sur un autre téléphone ou navigateur.</p>
    <div class="row"><button class="btn primary" id="xDl">Télécharger le fichier</button></div><p>Ou copie ce code :</p><textarea readonly id="xCode">${code}</textarea>
    <div class="row"><button class="btn small" id="xCopy">Copier le code</button></div><p id="xMsg"></p>`, { top: true });
  tap(p.querySelector('#xDl'), () => { const b = new Blob([code], { type: 'text/plain' }), u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = nm; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); p.querySelector('#xMsg').textContent = 'Fichier enregistré dans Téléchargements.'; });
  tap(p.querySelector('#xCopy'), () => { const t = p.querySelector('#xCode'); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* rien */ } if (!ok && navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {}); p.querySelector('#xMsg').textContent = 'Code copié.'; });
}
export function importScreen(slot, onDone) {
  const p = openPanel(`<h3>Importer une partie</h3><p>Choisis le fichier de sauvegarde ou colle le code. La partie ira dans l'emplacement ${slot}.</p>
    <div class="row"><button class="btn primary" id="iPick">Choisir le fichier</button></div><input type="file" id="iFile" accept=".txt,.json,text/plain" style="display:none">
    <textarea id="iTxt" placeholder="BRUMES1:…"></textarea><div class="row"><button class="btn small" id="iGo">Importer ce code</button></div><p id="iMsg"></p>`, { top: true });
  const go = async txt => {
    const g = importCode(txt);
    if (!g) { p.querySelector('#iMsg').textContent = 'Ce code n\'est pas une sauvegarde de Brumes.'; return; }
    g.slot = slot; await saveSlot(g); toast('Partie importée.');
    if (onDone) onDone(); else location.reload();
  };
  tap(p.querySelector('#iPick'), () => p.querySelector('#iFile').click());
  p.querySelector('#iFile').onchange = e => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => go(String(r.result)); r.readAsText(f); };
  tap(p.querySelector('#iGo'), () => go(p.querySelector('#iTxt').value));
}

// ------------------------------------------------------------------ boutique
export async function shop(id) {
  const D = C.D, S = D.monde.boutiques[id];
  const draw = () => {
    const p = openPanel(`<h3>Comptoir</h3><p class="muted" style="margin:0;font-size:14px">${C.G.eclats.toLocaleString('fr-FR')} Éclats · prix selon ta réputation ${S.faction ? 'auprès d\'' + FACTIONS[S.faction] : ''}</p>
      ${S.objets.map(k => { const pr = priceOf(k, S.faction), full = D.objets[k].cat === 'soin' && itemCount(k) >= SAC_MAX_SOIN; return `<button class="item" data-k="${k}" ${C.G.eclats < pr || full ? 'disabled style="opacity:.5"' : ''}><div class="inf">${D.objets[k].nom}<small>${D.objets[k].desc}${full ? ' (sac plein)' : ''}</small></div><span class="n">${pr} · ×${itemCount(k)}</span></button>`; }).join('')}`);
    bind(p, '.item', el => { const k = el.dataset.k, pr = priceOf(k, S.faction); if (C.G.eclats < pr) return; if (addItem(k, 1)) { C.G.eclats -= pr; sfx.menu(); updateHud(); persist(); } draw(); });
  };
  draw();
  await whenClosed();
}

// ------------------------------------------------------------------ premier Écho
export function chooseStarter() {
  const D = C.D, list = ['mechelot', 'gouttelin', 'bourgeon'];
  return new Promise(res => {
    let sel = null;
    const draw = () => {
      const p = openPanel(`<h3>Choisis ton Écho</h3><div class="starters">${list.map(s => `<button class="starter ${sel === s ? 'sel' : ''}" data-s="${s}"><div class="sp">${echoImg(D, s)}</div><b>${D.echos[s].nom}</b><br>${typesHtml(s, 16)}</button>`).join('')}</div>
        ${sel ? `<p style="text-align:left">${D.echos[sel].desc}</p><p class="muted" style="text-align:left;font-size:14px">${D.echos[sel].role}. Talents possibles : ${D.echos[sel].talents.map(t => D.talents[t].nom).join(', ')}.</p><div class="row"><button class="btn primary" id="stOk">Prendre ${D.echos[sel].nom}</button></div>` : '<p class="muted">Touche un Écho pour le découvrir.</p>'}`, { close: false });
      bind(p, '.starter', el => { sel = el.dataset.s; cry(sel, 1); draw(); });
      if (sel) tap(p.querySelector('#stOk'), () => {
        const m = newEcho(D, sel, 5, C.rng);
        C.G.equipe.push(m); C.G.vus[sel] = 1; C.G.pris[sel] = 1;
        closePanel(); persist(true); res(m);
      });
    };
    draw();
  });
}

// ------------------------------------------------------------------ apprentissage et évolution
export async function learnPrompt(m, move) {
  const D = C.D, M = D.attaques[move];
  return new Promise(res => {
    const p = openPanel(`<h3>${D.echos[m.sp].nom} veut apprendre ${M.nom}</h3>
      <p style="text-align:left">${typeChip(D, M.type)} ${M.cat === 'statut' ? 'Statut' : (M.cat === 'phys' ? 'Physique' : 'Spéciale') + ' · puissance ' + M.p} · ${M.pp} charges<br><span class="muted">${M.desc}</span></p>
      <p>Il connaît déjà 4 attaques. Laquelle oublier ?</p>
      ${m.moves.map((sl, i) => { const A = D.attaques[sl.id]; return `<button class="item" data-i="${i}"><div class="inf">${typeIcon(D, A.type, 16)} ${A.nom}<small>${D.types[A.type].nom} · ${A.p || 'statut'} · ${A.pp} charges</small></div></button>`; }).join('')}
      <div class="row"><button class="btn" id="lNo">Ne pas apprendre ${M.nom}</button></div>`, { close: false });
    speak(`${D.echos[m.sp].nom} veut apprendre ${M.nom}. Il connaît déjà 4 attaques. Laquelle oublier ?`);
    bind(p, '[data-i]', el => { const old = D.attaques[m.moves[+el.dataset.i].id].nom; m.moves[+el.dataset.i] = moveSlot(D, move); closePanel(); toast(`${D.echos[m.sp].nom} oublie ${old} et apprend ${M.nom}.`); res(true); });
    tap(p.querySelector('#lNo'), () => { closePanel(); res(false); });
  });
}
export async function evolveScene(m, to) {
  const D = C.D, from = m.sp;
  const p = openPanel(`<div class="evo"><h3>Quoi ?</h3><div class="sp glow" id="evSp">${echoImg(D, from, '', m.irise)}</div><p id="evTxt">${D.echos[from].nom} évolue !</p><div class="row" id="evRow"></div></div>`, { close: false });
  cry(from, D.echos[from].stade); speak(`Quoi ? ${D.echos[from].nom} évolue !`);
  const sp = p.querySelector('#evSp');
  for (let i = 0; i < 9; i++) { await wait(300 - i * 22); sp.innerHTML = echoImg(D, i % 2 ? from : to, '', m.irise); }
  sp.classList.remove('glow');
  evolve(D, m, to); C.G.vus[to] = 1; C.G.pris[to] = 1;
  sp.innerHTML = echoImg(D, to, '', m.irise); sfx.levelUp(); cry(to, D.echos[to].stade);
  p.querySelector('#evTxt').innerHTML = `${D.echos[from].nom} est devenu <b>${D.echos[to].nom}</b> !`; speak(`${D.echos[from].nom} est devenu ${D.echos[to].nom} !`);
  const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = 'Continuer'; p.querySelector('#evRow').appendChild(b);
  await new Promise(r => tap(b, r));
  closePanel(); persist(true);
  // attaques apprises au niveau actuel par la nouvelle forme
  for (const [l, mv] of D.echos[to].appr) if (l === m.lvl && !m.moves.some(s => s.id === mv)) { if (m.moves.length < 4) m.moves.push(moveSlot(D, mv)); else await learnPrompt(m, mv); }
}

// ------------------------------------------------------------------ fin du jalon
export async function endMilestone() {
  const fin = C.G.flags.sceau3;
  openPanel((fin ? `<h3>Fin de l'acte 1</h3>
    <p>Trois Sceaux sont brisés. Le Moulinelle, le Tailleroc et la Dame du lac se sont tus, et la brume a quitté la Basse-Vallée et l'abbaye.</p>
    <p>Halcyon est satisfaite de son arpenteur. Le Cercle, lui, connaît maintenant ton visage.</p>`
    : `<h3>Fin de l'acte 1, première partie</h3>
    <p>Le premier Sceau est brisé. La brume recule sur la Basse-Vallée, et avec elle le chant du Moulinelle.</p>`)
    + `<p class="muted">Ce jalon s'arrête ici. Tu peux continuer à explorer, compléter l'encyclopédie et entraîner ton équipe : ta partie sera reprise telle quelle dans la suite.</p>
    <div class="row"><button class="btn primary" data-x>Continuer</button></div>`, { close: false });
  speak($('panel').innerText);
  tap($('panel').querySelector('[data-x]'), () => closePanel());
  await whenClosed();
}
export { healAll, esc };
