// Sauvegarde : IndexedDB (stockage persistant demandé), 3 emplacements, versions et migrations, export en code.
export const SAVE_VERSION = 1;
const DB = 'brumes', STORE = 'parties', LS = 'brumes-partie-';

// Une migration par version : MIGRATIONS[n] transforme une sauvegarde v(n-1) en v(n).
const MIGRATIONS = {
  // 2: g => { g.nouveauChamp = g.nouveauChamp ?? 0; return g; },
};
export function migrate(g) {
  let v = g.v || 1;
  while (v < SAVE_VERSION) { v++; if (MIGRATIONS[v]) g = MIGRATIONS[v](g); g.v = v; }
  return g;
}

let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (!('indexedDB' in self)) return rej(new Error('IndexedDB indisponible'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'slot' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode), s = t.objectStore(STORE);
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });
}

export async function askPersistence() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (e) { /* rien */ }
}
export async function saveSlot(g) {
  const data = JSON.parse(JSON.stringify(g));
  data.v = SAVE_VERSION; data.maj = Date.now();
  try { await tx('readwrite', s => s.put(data)); }
  catch (e) { try { localStorage.setItem(LS + g.slot, JSON.stringify(data)); } catch (e2) { /* plein */ } }
}
export async function loadSlot(n) {
  let g = null;
  try { g = await tx('readonly', s => s.get(n)); } catch (e) { /* repli */ }
  if (!g) { try { g = JSON.parse(localStorage.getItem(LS + n)); } catch (e) { g = null; } }
  return g ? migrate(g) : null;
}
export async function deleteSlot(n) {
  try { await tx('readwrite', s => s.delete(n)); } catch (e) { /* rien */ }
  try { localStorage.removeItem(LS + n); } catch (e) { /* rien */ }
}
export async function listSlots() { return Promise.all([1, 2, 3].map(loadSlot)); }

export function exportCode(g) {
  const j = JSON.stringify({ ...g, v: SAVE_VERSION });
  return 'BRUMES1:' + btoa(unescape(encodeURIComponent(j)));
}
export function importCode(txt) {
  txt = (txt || '').trim();
  try {
    const j = txt.startsWith('BRUMES1:') ? JSON.parse(decodeURIComponent(escape(atob(txt.slice(8).replace(/\s+/g, ''))))) : JSON.parse(txt);
    if (j && Array.isArray(j.equipe) && j.flags && typeof j.x === 'number') return migrate(j);
  } catch (e) { /* invalide */ }
  return null;
}

const SET = 'brumes-reglages';
export function loadSettings() {
  const def = { son: true, musique: true, vibration: true, vitesse: 1, texteInstant: false, lecture: false, taille: 1 };
  try { return Object.assign(def, JSON.parse(localStorage.getItem(SET)) || {}); } catch (e) { return def; }
}
export function storeSettings(s) { try { localStorage.setItem(SET, JSON.stringify(s)); } catch (e) { /* rien */ } }
