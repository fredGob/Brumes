// Dialogues et scripts d'histoire décrits en données (data-src/monde.json).
import { C, $, toast } from './ctx.js';
import { sfx } from '../audio.js';
import { speak, repeatVoice, voiceOn } from '../voice.js';
import { addItem, changeRep, healAll, persist, updateHud, FACTIONS } from './game.js';

let dlgNext = null;
export function dialogOpen() { return !!dlgNext; }
export function advance() { if (dlgNext) { const r = dlgNext; dlgNext = null; r(); sfx.menu(); return true; } return false; }

export function say(lines, who = '', narre = false) {
  if (!Array.isArray(lines)) lines = [lines];
  return new Promise(async res => {
    const d = $('dlg');
    d.classList.add('on'); d.classList.toggle('narre', narre); d.classList.toggle('voix', voiceOn());
    $('dlgWho').textContent = who || '';
    for (const l of lines) {
      $('dlgTxt').innerHTML = l; speak(l);
      await new Promise(r => { setTimeout(() => { dlgNext = r; }, 120); });
    }
    d.classList.remove('on'); dlgNext = null; res();
  });
}
export const narrate = lines => say(lines, '', true);
$('dlg').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.target.closest('#dlgRep')) { repeatVoice(); return; } advance(); });

export class Abort extends Error {}

function cond(c) {
  const neg = c.startsWith('!'); if (neg) c = c.slice(1);
  let v = false;
  if (c.startsWith('flag:')) v = !!C.G.flags[c.slice(5)];
  else if (c.startsWith('objet:')) v = (C.G.sac[c.slice(6)] || 0) > 0;
  else if (c.startsWith('rep:')) { const m = c.slice(4).match(/^(\w+)(>=|<=|>|<)(-?\d+)$/); if (m) { const x = C.G.rep[m[1]] || 0, n = +m[3]; v = m[2] === '>=' ? x >= n : m[2] === '<=' ? x <= n : m[2] === '>' ? x > n : x < n; } }
  return neg ? !v : v;
}

// hooks fournis par d'autres modules (évite les imports circulaires au chargement)
export const hooks = { trainerBattle: null, chooseStarter: null, shop: null, choice: null, endMilestone: null };

export async function runScript(steps) {
  const D = C.D;
  for (const s of steps) {
    const op = s[0];
    if (op === 'dit') await say(s[2], s[1]);
    else if (op === 'narre') await narrate(s[1]);
    else if (op === 'si') await runScript(cond(s[1]) ? s[2] : (s[3] || []));
    else if (op === 'choix') {
      const i = await hooks.choice(s[1], s[2].map(o => o[0]));
      await runScript(s[2][i][1]);
    }
    else if (op === 'drapeau') C.G.flags[s[1]] = 1;
    else if (op === 'rep') {
      changeRep(s[1], s[2]); updateHud();
      toast(`Réputation ${FACTIONS[s[1]]} : ${s[2] > 0 ? 'en hausse' : 'en baisse'} (${C.G.rep[s[1]] > 0 ? '+' : ''}${C.G.rep[s[1]]})`);
    }
    else if (op === 'donne') {
      const n = addItem(s[1], s[2] || 1);
      await say(`Tu reçois <b>${D.objets[s[1]].nom}</b>${n > 1 ? ` ×${n}` : ''}.` + (n < (s[2] || 1) ? ' (Ton sac est plein pour cet objet.)' : ''));
    }
    else if (op === 'eclats') { if (s[1]) { C.G.eclats += s[1]; updateHud(); await say(`Tu reçois <b>${s[1]} Éclats</b>.`); } }
    else if (op === 'combat') { const r = await hooks.trainerBattle(s[1]); if (r !== 'win') throw new Abort(); }
    else if (op === 'starter') await hooks.chooseStarter();
    else if (op === 'soin') { healAll(); sfx.heal(); }
    else if (op === 'boutique') await hooks.shop(s[1]);
    else if (op === 'quete') { if (C.G.quetes[s[1]] !== 'done') { C.G.quetes[s[1]] = 'active'; toast('Journal : ' + (D.monde.quetes[s[1]] || s[2] || '')); } }
    else if (op === 'quete_finie') C.G.quetes[s[1]] = 'done';
    else if (op === 'prend') { C.G.sac[s[1]] = Math.max(0, (C.G.sac[s[1]] || 0) - (s[2] || 1)); }
    else if (op === 'fin_jalon') await hooks.endMilestone();
    persist();
  }
}
export async function runNamed(name) {
  try { await runScript(C.D.monde.scripts[name]); }
  catch (e) { if (!(e instanceof Abort)) throw e; }
}
