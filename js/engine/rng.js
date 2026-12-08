// Générateur pseudo-aléatoire à graine (mulberry32).
// L'état tient dans un entier : un combat se rejoue à l'identique avec la même graine.
export function makeRng(seed = Date.now() >>> 0) {
  const r = {
    s: seed >>> 0,
    next() {
      let t = (r.s = (r.s + 0x6d2b79f5) >>> 0);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(a, b) { return a + Math.floor(r.next() * (b - a + 1)); },
    chance(p) { return r.next() < p; },
    pick(arr) { return arr[Math.floor(r.next() * arr.length)]; },
    weighted(entries) { // [[valeur, poids], ...]
      const tot = entries.reduce((s, e) => s + e[1], 0);
      let x = r.next() * tot;
      for (const e of entries) { x -= e[1]; if (x < 0) return e[0]; }
      return entries[entries.length - 1][0];
    },
  };
  return r;
}
