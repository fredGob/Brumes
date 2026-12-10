// État partagé entre les modules d'interface.
import { loadSettings } from '../save.js';

export const C = {
  D: null,          // données de jeu (data/jeu.json)
  G: null,          // partie en cours (sauvegardée)
  rng: null,        // hasard du monde
  reglages: loadSettings(),
  busy: false,      // un dialogue, un combat ou un menu bloque le déplacement
};
export const $ = id => document.getElementById(id);
export const wait = ms => new Promise(r => setTimeout(r, ms));
export function speedMs(ms) { const v = C.reglages.vitesse; return v === 0 ? Math.min(60, ms * 0.1) : v === 2 ? ms * 0.5 : ms; }
export function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.tm); toast.tm = setTimeout(() => el.classList.remove('on'), 4000); }
export function isNight() { const h = new Date().getHours(); return h >= 20 || h < 6; }
export function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// Toucher fiable sur téléphone : pointerup, touchend ou click, le premier gagne.
export function tap(el, fn) {
  const born = performance.now(); let last = 0;
  const go = e => {
    const now = performance.now();
    if (el.disabled || now - born < 60 || now - last < 400) return;
    last = now; try { if (e && e.cancelable) e.preventDefault(); } catch (_) { /* rien */ }
    el.classList.add('pressed');
    setTimeout(() => { el.classList.remove('pressed'); try { fn(e); } catch (err) { console.error(err); toast('Erreur : ' + err.message); } }, 0);
  };
  el.addEventListener('pointerup', go); el.addEventListener('touchend', go, { passive: false }); el.addEventListener('click', go);
}
