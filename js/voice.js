// Lecture à voix haute (comme dans Pattes d'Aventure) : synthèse vocale du navigateur, voix française.
// Activée dans les Réglages. speak() renvoie la durée estimée de la phrase (ms) pour laisser le temps de l'écouter.
import { C } from './ui/ctx.js';

let VOICE = null, last = '';
function pickVoice() {
  try { const vs = speechSynthesis.getVoices(); VOICE = vs.find(v => /^fr[-_]FR/i.test(v.lang)) || vs.find(v => /^fr/i.test(v.lang)) || null; } catch (e) { /* rien */ }
}
try { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; } catch (e) { /* rien */ }

export function voiceOn() { return !!C.reglages?.lecture; }
export function voiceAvailable() { return 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window; }
export function hasFrenchVoice() { pickVoice(); return !!VOICE; }
export function plain(t) {
  return String(t || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[«»…▼▲✦★☆·]/g, m => (m === '…' ? '.' : m === '·' ? ',' : ' ')).replace(/\s+/g, ' ').trim();
}
export function stopVoice() { try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* rien */ } }
export function speak(t, { force = false } = {}) {
  if (!force && !voiceOn()) return 0;
  const k = plain(t); if (!k || !voiceAvailable()) return 0;
  last = k; stopVoice();
  setTimeout(() => {
    if (last !== k) return;
    try { const u = new SpeechSynthesisUtterance(k); u.lang = 'fr-FR'; if (VOICE) u.voice = VOICE; u.rate = 0.95; speechSynthesis.speak(u); } catch (e) { /* rien */ }
  }, 80);
  return 600 + k.length * 70;
}
export function repeatVoice() { if (last) speak(last, { force: true }); }
