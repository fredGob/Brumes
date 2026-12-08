// Bruitages synthétisés en direct (WebAudio), comme dans Pattes d'Aventure.
// Le cri de chaque espèce est généré à partir de quelques paramètres (hauteur, grain, durée).
import { C } from './ui/ctx.js';

let AC = null;
function ac() {
  if (!C.reglages.son) return null;
  try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) { AC = null; }
  return AC;
}
export function unlockAudio() { ac(); }

export function blip(f = 660, d = 0.06, type = 'sine', v = 0.12) {
  const a = ac(); if (!a) return;
  const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.75, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + 0.02);
}
function noise(a, d) {
  const b = a.createBuffer(1, Math.ceil(a.sampleRate * d), a.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource(); s.buffer = b; return s;
}
export function hit(strong = false) {
  const a = ac(); if (!a) return;
  const t = a.currentTime, s = noise(a, 0.18), f = a.createBiquadFilter(), g = a.createGain();
  f.type = 'lowpass'; f.frequency.setValueAtTime(strong ? 2400 : 1400, t); f.frequency.exponentialRampToValueAtTime(200, t + 0.18);
  g.gain.setValueAtTime(strong ? 0.5 : 0.32, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  s.connect(f); f.connect(g); g.connect(a.destination); s.start(t);
  blip(strong ? 140 : 180, 0.12, 'square', 0.08);
}
function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
export function cry(sp, stade = 1, faint = false) {
  const a = ac(); if (!a) return;
  const h = hash(sp), t = a.currentTime;
  const f0 = (220 + (h % 420)) * (1.25 - stade * 0.15) * (faint ? 0.7 : 1);
  const d = (0.22 + ((h >> 8) % 20) / 100) * (faint ? 1.6 : 1) + stade * 0.05;
  const grain = ((h >> 13) % 100) / 100;
  const o = a.createOscillator(), g = a.createGain(), bp = a.createBiquadFilter(), lfo = a.createOscillator(), lg = a.createGain();
  o.type = grain > 0.6 ? 'sawtooth' : grain > 0.3 ? 'square' : 'triangle';
  bp.type = 'bandpass'; bp.Q.value = 2 + grain * 4; bp.frequency.value = f0 * 2.2;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f0 * (faint ? 0.5 : 1.3 + grain * 0.4), t + d * 0.35);
  o.frequency.exponentialRampToValueAtTime(f0 * (faint ? 0.35 : 0.8), t + d);
  lfo.frequency.value = 6 + grain * 20; lg.gain.value = f0 * 0.04 * (1 + grain); lfo.connect(lg); lg.connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.03); g.gain.setValueAtTime(0.32, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(bp); bp.connect(g); g.connect(a.destination); o.start(t); lfo.start(t); o.stop(t + d + 0.05); lfo.stop(t + d + 0.05);
}
export function chime(notes = [523, 659, 784], step = 0.11, type = 'triangle') {
  notes.forEach((f, i) => setTimeout(() => blip(f, 0.22, type, 0.14), i * step * 1000));
}
export const sfx = {
  levelUp: () => chime([440, 554, 659, 880]),
  heal: () => chime([660, 880, 1175], 0.09, 'sine'),
  victory: () => chime([392, 494, 587, 784], 0.14),
  shake: () => blip(260, 0.08, 'sine', 0.16),
  caught: () => chime([523, 784, 1046], 0.12),
  menu: () => blip(720, 0.04, 'sine', 0.08),
  bump: () => blip(160, 0.06, 'sine', 0.08),
  step: () => blip(520, 0.03, 'sine', 0.04),
  encounter: () => { blip(220, 0.25, 'sawtooth', 0.06); setTimeout(() => blip(165, 0.35, 'sawtooth', 0.06), 160); },
  status: () => blip(300, 0.2, 'triangle', 0.1),
};
export function buzz(ms) { if (C.reglages.vibration && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* rien */ } } }

// ------------------------------------------------------------------ musique
// Thèmes génératifs en attendant les morceaux définitifs : nappe d'accords, basse et mélodie
// tirées au hasard dans une gamme. Si un fichier audio/<thème>.ogg existe dans monde.musiques,
// il remplacera le thème généré (prévu par la spec, chargé région par région).
const THEMES = {
  vallee: { root: 220, bpm: 76, scale: [0, 2, 4, 7, 9], prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], dens: 0.32, lead: 'triangle', bass: false },
  foret: { root: 196, bpm: 58, scale: [0, 2, 3, 7, 8], prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]], dens: 0.22, lead: 'sine', bass: false },
  carriere: { root: 174.6, bpm: 84, scale: [0, 2, 5, 7, 10], prog: [[0, 7, 12], [-2, 5, 10], [3, 7, 10], [-5, 2, 7]], dens: 0.3, lead: 'triangle', bass: true },
  combat: { root: 164.8, bpm: 132, scale: [0, 3, 5, 7, 10], prog: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5]], dens: 0.62, lead: 'square', bass: true },
  gardien: { root: 146.8, bpm: 120, scale: [0, 1, 3, 7, 8], prog: [[0, 3, 7], [1, 5, 8], [-4, 0, 3], [-5, -1, 2]], dens: 0.7, lead: 'sawtooth', bass: true },
};
let cur = null, timer = null, mGain = null, nextT = 0, step = 0;
function mus() { const a = ac(); return a && C.reglages.musique !== false ? a : null; }
function note(a, out, f, t, d, type, v) {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.08, d * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
}
function tick() {
  const a = mus(); if (!a || !cur) return;
  const th = THEMES[cur], beat = 60 / th.bpm / 2; // croches
  while (nextT < a.currentTime + 0.4) {
    const bar = Math.floor(step / 8) % th.prog.length, inBar = step % 8, ch = th.prog[bar];
    const hz = s => th.root * Math.pow(2, s / 12);
    if (inBar === 0) for (const s of ch) note(a, mGain, hz(s), nextT, beat * 8.2, 'sine', 0.05);
    if (th.bass && inBar % 4 === 0) note(a, mGain, hz(ch[0] - 12), nextT, beat * 1.6, 'triangle', 0.12);
    if (Math.random() < th.dens && inBar % (th.dens > 0.5 ? 1 : 2) === 0) {
      const deg = th.scale[Math.floor(Math.random() * th.scale.length)] + (Math.random() < 0.3 ? 12 : 0);
      note(a, mGain, hz(deg + 12), nextT, beat * (1.2 + Math.random()), th.lead, th.lead === 'square' || th.lead === 'sawtooth' ? 0.035 : 0.07);
    }
    nextT += beat; step++;
  }
}
let fileEl = null;
export const music = {
  play(theme) {
    if (!THEMES[theme]) theme = 'vallee';
    if (cur === theme && (timer || fileEl)) return;
    this.stop(); cur = theme;
    const a = mus(); if (!a) return;
    // morceau enregistré (audio/<thème>.ogg déclaré dans monde.musiques) : il remplace le thème généré
    const f = C.D?.monde?.musiques?.[theme];
    if (f) {
      fileEl = new Audio(f); fileEl.loop = true; fileEl.volume = 0.45;
      fileEl.play().catch(() => { fileEl = null; if (cur === theme) { cur = null; this.play(theme); } });
      return;
    }
    mGain = a.createGain(); const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    mGain.gain.setValueAtTime(0.0001, a.currentTime); mGain.gain.exponentialRampToValueAtTime(0.5, a.currentTime + 1.5);
    mGain.connect(lp); lp.connect(a.destination);
    nextT = a.currentTime + 0.1; step = 0; timer = setInterval(tick, 120); tick();
  },
  stop() {
    clearInterval(timer); timer = null;
    if (fileEl) { const el = fileEl; fileEl = null; let v = el.volume; const fade = setInterval(() => { v -= 0.05; if (v <= 0) { clearInterval(fade); el.pause(); } else el.volume = v; }, 40); }
    if (mGain && AC) { const g = mGain; try { g.gain.cancelScheduledValues(AC.currentTime); g.gain.setValueAtTime(g.gain.value, AC.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + 0.6); } catch (e) { /* rien */ } setTimeout(() => g.disconnect(), 800); }
    mGain = null; cur = null;
  },
  get theme() { return cur; },
};
