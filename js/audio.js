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
