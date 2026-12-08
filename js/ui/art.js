// Dessins vectoriels : Échos assemblés par pièces, icônes de types, personnages.
// Chaque espèce est décrite en données (corps, tête, queue, motif, couleurs) dans echos.csv.

const L = '#1d1a22';
let UID = 0;

function shade(hex, f) { // f<1 assombrit, f>1 éclaircit
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (f < 1) { r *= f; g *= f; b *= f; } else { r += (255 - r) * (f - 1); g += (255 - g) * (f - 1); b += (255 - b) * (f - 1); }
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

// ------------------------------------------------------------------ pièces
function eyes(cx, cy, gap, mood, big, c2) {
  const xs = [cx - gap / 2, cx + gap / 2];
  if (mood === 'ko') return xs.map(x => `<path d="M${x - 4} ${cy - 4} l8 8 M${x + 4} ${cy - 4} l-8 8" stroke="${L}" stroke-width="3" stroke-linecap="round"/>`).join('');
  const rx = big ? 6 : 5, ry = big ? 6.5 : 4.2;
  return xs.map(x => `<ellipse cx="${x}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#f4efe6" stroke="${L}" stroke-width="2"/>`
    + `<ellipse cx="${x + 0.8}" cy="${cy + 0.3}" rx="${big ? 3 : 2}" ry="${big ? 4.2 : 3.4}" fill="${shade(c2, 0.45)}"/>`
    + `<ellipse cx="${x + 0.8}" cy="${cy + 0.3}" rx="${big ? 1.2 : 0.9}" ry="${big ? 3.2 : 2.8}" fill="${L}"/>`
    + `<circle cx="${x + 2}" cy="${cy - 1.6}" r="1.2" fill="#fff"/>`).join('');
}
function ears(kind, x, y, w, c1, c2, stade) {
  const s = 1 + (stade - 1) * 0.15;
  const l = x - w / 2, r = x + w / 2;
  switch (kind) {
    case 'pointues': return `<path d="M${l} ${y + 6} L${l - 4 * s} ${y - 18 * s} L${l + 12} ${y - 2} Z M${r} ${y + 6} L${r + 4 * s} ${y - 18 * s} L${r - 12} ${y - 2} Z" fill="${c1}" stroke="${L}" stroke-width="3" stroke-linejoin="round"/>`
      + `<path d="M${l + 1} ${y + 2} L${l - 1.5 * s} ${y - 11 * s} L${l + 8} ${y - 1} Z M${r - 1} ${y + 2} L${r + 1.5 * s} ${y - 11 * s} L${r - 8} ${y - 1} Z" fill="${shade(c2, 0.8)}" opacity=".8"/>`;
    case 'rondes': return `<circle cx="${l + 2}" cy="${y - 4}" r="${7 * s}" fill="${c1}" stroke="${L}" stroke-width="3"/><circle cx="${r - 2}" cy="${y - 4}" r="${7 * s}" fill="${c1}" stroke="${L}" stroke-width="3"/>`
      + `<circle cx="${l + 2}" cy="${y - 4}" r="${3.5 * s}" fill="${shade(c2, 0.85)}"/><circle cx="${r - 2}" cy="${y - 4}" r="${3.5 * s}" fill="${shade(c2, 0.85)}"/>`;
    case 'cornes': return `<path d="M${l + 4} ${y + 2} q${-10 * s} ${-8 * s} ${-6 * s} ${-24 * s} q${4} ${12 * s} ${14} ${18 * s} Z M${r - 4} ${y + 2} q${10 * s} ${-8 * s} ${6 * s} ${-24 * s} q${-4} ${12 * s} ${-14} ${18 * s} Z" fill="${shade(c2, 0.9)}" stroke="${L}" stroke-width="2.5" stroke-linejoin="round"/>`;
    case 'feuilles': return `<path d="M${x} ${y + 2} q${-18 * s} ${-6 * s} ${-14 * s} ${-24 * s} q${14 * s} ${4 * s} ${14 * s} ${24 * s} Z" fill="${c2}" stroke="${L}" stroke-width="2.5"/><path d="M${x} ${y + 2} q${16 * s} ${-10 * s} ${18 * s} ${-20 * s} q${-14 * s} ${0} ${-18 * s} ${20 * s} Z" fill="${shade(c2, 0.8)}" stroke="${L}" stroke-width="2.5"/><path d="M${x} ${y + 2} l${-7 * s} ${-14 * s}" stroke="${L}" stroke-width="1.5"/>`;
    case 'antennes': return `<path d="M${x - 6} ${y + 2} q${-6} ${-14 * s} ${-14} ${-18 * s} M${x + 6} ${y + 2} q${6} ${-14 * s} ${14} ${-18 * s}" stroke="${L}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`
      + `<circle cx="${x - 20}" cy="${y - 16 * s}" r="${4 * s}" fill="${c2}" stroke="${L}" stroke-width="2"/><circle cx="${x + 20}" cy="${y - 16 * s}" r="${4 * s}" fill="${c2}" stroke="${L}" stroke-width="2"/>`;
    case 'crete': return [0, 1, 2].map(i => `<path d="M${x - 8 + i * 8} ${y + 4} q${-6 + i * 4} ${-16 * s} ${2 + i * 3} ${-22 * s + i * 4} q${2} ${12 * s} ${4} ${22 * s - i * 2} Z" fill="${i === 1 ? c2 : shade(c2, 0.75)}" stroke="${L}" stroke-width="2.2" stroke-linejoin="round"/>`).join('');
    default: return '';
  }
}
function tail(kind, x, y, c1, c2, stade) {
  const s = 1 + (stade - 1) * 0.18;
  const stem = `<path d="M${x} ${y} q${18 * s} ${-4} ${20 * s} ${-26 * s}" stroke="${L}" stroke-width="${11}" fill="none" stroke-linecap="round"/><path d="M${x} ${y} q${18 * s} ${-4} ${20 * s} ${-26 * s}" stroke="${c1}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  const tx = x + 20 * s, ty = y - 26 * s;
  switch (kind) {
    case 'flamme': return stem + `<path d="M${tx} ${ty + 4} q${-11 * s} ${-8 * s} ${-3 * s} ${-22 * s} q${3} ${8 * s} ${8} ${6 * s} q${-1} ${-9 * s} ${5} ${-14 * s} q${8 * s} ${15 * s} ${-2} ${30 * s} Z" fill="${c2}" stroke="${L}" stroke-width="2.5" stroke-linejoin="round"/><path d="M${tx} ${ty + 1} q${-4 * s} ${-5 * s} ${0} ${-11 * s} q${5 * s} ${6 * s} ${0} ${11 * s} Z" fill="#fff3c0" opacity=".85"/>`;
    case 'nageoire': return stem + `<path d="M${tx} ${ty + 2} q${-12 * s} ${-6 * s} ${-4 * s} ${-18 * s} q${6 * s} ${8 * s} ${16 * s} ${2 * s} q${-2 * s} ${12 * s} ${-12 * s} ${16 * s} Z" fill="${c2}" stroke="${L}" stroke-width="2.5" stroke-linejoin="round"/>`;
    case 'feuille': return stem + `<path d="M${tx} ${ty + 2} q${-14 * s} ${-12 * s} ${-2 * s} ${-26 * s} q${12 * s} ${14 * s} ${2 * s} ${26 * s} Z" fill="${c2}" stroke="${L}" stroke-width="2.5"/><path d="M${tx} ${ty + 2} l${-1 * s} ${-20 * s}" stroke="${L}" stroke-width="1.4"/>`;
    case 'eclair': return `<path d="M${x - 2} ${y} l${14 * s} ${-12 * s} l${-6 * s} ${-2 * s} l${12 * s} ${-16 * s} l${-4 * s} ${12 * s} l${7 * s} ${2 * s} Z" fill="${c2}" stroke="${L}" stroke-width="2.5" stroke-linejoin="round"/>`;
    case 'touffe': return stem + `<g fill="${c2}" stroke="${L}" stroke-width="2"><ellipse cx="${tx}" cy="${ty - 2}" rx="${8 * s}" ry="${6 * s}"/><ellipse cx="${tx + 4 * s}" cy="${ty - 8 * s}" rx="${6 * s}" ry="${5 * s}"/></g>`;
    case 'dard': return stem + `<path d="M${tx - 5} ${ty + 2} L${tx + 2} ${ty - 16 * s} L${tx + 7} ${ty + 2} Z" fill="${c2}" stroke="${L}" stroke-width="2.5" stroke-linejoin="round"/>`;
    default: return '';
  }
}
function pattern(kind, c2, box) {
  const [x, y, w, h] = box;
  const pts = [[0.25, 0.35], [0.6, 0.25], [0.45, 0.65], [0.78, 0.6], [0.15, 0.7]];
  switch (kind) {
    case 'taches': return pts.map(([a, b], i) => `<ellipse cx="${x + w * a}" cy="${y + h * b}" rx="${3 + (i % 2) * 2}" ry="${2.5 + (i % 3)}" fill="${shade(c2, 0.7)}" opacity=".55"/>`).join('');
    case 'rayures': return [0.25, 0.45, 0.65].map(a => `<path d="M${x + w * a} ${y} q${-4} ${h / 2} ${2} ${h}" stroke="${shade(c2, 0.6)}" stroke-width="3.5" fill="none" opacity=".55"/>`).join('');
    case 'cristaux': return pts.slice(0, 3).map(([a, b]) => `<path d="M${x + w * a} ${y + h * b + 6} l4 -12 l4 12 Z" fill="${c2}" stroke="${L}" stroke-width="1.5" opacity=".9"/>`).join('');
    case 'veines': return `<path d="M${x + w * 0.2} ${y + h * 0.8} q${w * 0.2} ${-h * 0.3} ${w * 0.35} ${-h * 0.2} t${w * 0.3} ${-h * 0.35} M${x + w * 0.45} ${y + h * 0.65} l${w * 0.05} ${-h * 0.3}" stroke="${shade(c2, 0.85)}" stroke-width="2" fill="none" opacity=".7"/>`;
    case 'braises': return pts.map(([a, b]) => `<circle cx="${x + w * a}" cy="${y + h * b}" r="2.2" fill="${c2}" opacity=".9"/>`).join('');
    case 'vagues': return [0.35, 0.6].map(b => `<path d="M${x + w * 0.1} ${y + h * b} q${w * 0.1} -5 ${w * 0.2} 0 t${w * 0.2} 0 t${w * 0.2} 0 t${w * 0.2} 0" stroke="${shade(c2, 0.9)}" stroke-width="2.5" fill="none" opacity=".75"/>`).join('');
    default: return '';
  }
}

// ------------------------------------------------------------------ corps
function grad(id, c1) {
  return `<radialGradient id="${id}" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="${shade(c1, 1.28)}"/><stop offset=".6" stop-color="${c1}"/><stop offset="1" stop-color="${shade(c1, 0.62)}"/></radialGradient>`;
}
const BODIES = {
  quad(a, mood, id) {
    const { c1, c2 } = a, st = a.stade, s = 1 + (st - 1) * 0.08;
    const F = `url(#g${id})`;
    const legs = [[40, 0], [54, 1], [72, 0], [84, 1]].map(([x, back]) => `<rect x="${x - 5}" y="88" width="10" height="${17}" rx="5" fill="${back ? shade(c1, 0.75) : c1}" stroke="${L}" stroke-width="3"/>`).join('');
    return {
      back: tail(a.queue, 88, 82, c1, c2, st),
      body: `<ellipse cx="64" cy="82" rx="${31 * s}" ry="${19 * s}" fill="${F}" stroke="${L}" stroke-width="3.5"/>${legs}`,
      clip: `<ellipse cx="64" cy="82" rx="${31 * s}" ry="${19 * s}"/>`, box: [34, 64, 60, 36],
      head: ears(a.tete, 46, 44, 32, c1, c2, st) + `<ellipse cx="46" cy="56" rx="${22 * s}" ry="${19 * s}" fill="${F}" stroke="${L}" stroke-width="3.5"/>`
        + `<ellipse cx="44" cy="66" rx="10" ry="6" fill="${shade(c1, 1.35)}" opacity=".7"/>` + eyes(46, 55, 16, mood, false, c2)
        + `<path d="M43 64 h6 l-3 3 z" fill="${L}"/><path d="M46 67 q-3 4 -7 2 M46 67 q3 4 7 2" stroke="${L}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
    };
  },
  oiseau(a, mood, id) {
    const { c1, c2 } = a, st = a.stade, F = `url(#g${id})`;
    return {
      back: tail(a.queue === 'touffe' ? 'aucune' : a.queue, 82, 92, c1, c2, st) + `<path d="M40 92 l-14 10 l4 -14 l-10 2 l12 -10 Z" fill="${shade(c2, 0.8)}" stroke="${L}" stroke-width="2.5" stroke-linejoin="round"/>`,
      body: `<path d="M56 104 v6 M66 104 v6 M52 110 h8 M62 110 h8" stroke="${L}" stroke-width="3" stroke-linecap="round"/><ellipse cx="60" cy="74" rx="${26 + st * 2}" ry="${30 + st}" fill="${F}" stroke="${L}" stroke-width="3.5"/>`
        + `<ellipse cx="60" cy="86" rx="15" ry="14" fill="${shade(c1, 1.4)}" opacity=".55"/>`,
      clip: `<ellipse cx="60" cy="74" rx="${26 + st * 2}" ry="${30 + st}"/>`, box: [36, 70, 48, 30],
      head: ears(a.tete, 60, 46, 26, c1, c2, st) + eyes(60, 60, 18, mood, false, c2)
        + `<path d="M55 65 L67 69 L55 74 Z" fill="${c2}" stroke="${L}" stroke-width="2.2" stroke-linejoin="round"/>`
        + `<path d="M78 66 q${20 + st * 4} 10 ${16 + st * 4} 34 q-12 -6 -18 -18 Z" fill="${shade(c1, 0.8)}" stroke="${L}" stroke-width="3" stroke-linejoin="round"/>`
        + `<path d="M42 66 q${-20 - st * 4} 10 ${-16 - st * 4} 34 q12 -6 18 -18 Z" fill="${shade(c1, 0.8)}" stroke="${L}" stroke-width="3" stroke-linejoin="round"/>`,
    };
  },
  boule(a, mood, id) {
    const { c1, c2 } = a, st = a.stade, F = `url(#g${id})`;
    return {
      back: `<ellipse cx="60" cy="110" rx="22" ry="5" fill="#000" opacity=".25"/>` + tail(a.queue, 80, 70, c1, c2, st),
      body: `<circle cx="60" cy="64" r="${28 + st * 2}" fill="${F}" stroke="${L}" stroke-width="3.5"/>`
        + `<path d="M34 74 q-10 4 -8 12 M86 74 q10 4 8 12" stroke="${L}" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M34 74 q-10 4 -8 12 M86 74 q10 4 8 12" stroke="${c1}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
      clip: `<circle cx="60" cy="64" r="${28 + st * 2}"/>`, box: [34, 60, 52, 30],
      head: ears(a.tete, 60, 40, 22, c1, c2, st) + eyes(60, 60, 20, mood, true, c2) + `<path d="M55 74 q5 4 10 0" stroke="${L}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    };
  },
  golem(a, mood, id) {
    const { c1, c2 } = a, st = a.stade, F = `url(#g${id})`, w = 54 + st * 6;
    const x = 60 - w / 2;
    return {
      back: tail(a.queue, 82, 90, c1, c2, st),
      body: `<rect x="${x - 10}" y="66" width="16" height="26" rx="8" fill="${shade(c1, 0.8)}" stroke="${L}" stroke-width="3"/><rect x="${x + w - 6}" y="66" width="16" height="26" rx="8" fill="${shade(c1, 0.8)}" stroke="${L}" stroke-width="3"/>`
        + `<rect x="${x + 8}" y="96" width="14" height="12" rx="4" fill="${shade(c1, 0.7)}" stroke="${L}" stroke-width="3"/><rect x="${x + w - 22}" y="96" width="14" height="12" rx="4" fill="${shade(c1, 0.7)}" stroke="${L}" stroke-width="3"/>`
        + `<path d="M${x} 100 Q${x - 2} 52 ${x + 14} 44 Q60 34 ${x + w - 14} 44 Q${x + w + 2} 52 ${x + w} 100 Z" fill="${F}" stroke="${L}" stroke-width="3.5" stroke-linejoin="round"/>`
        + `<path d="M${x + 10} 84 l8 -4 l6 6 M${x + w - 12} 70 l-7 4" stroke="${shade(c1, 0.55)}" stroke-width="2" fill="none"/>`,
      clip: `<path d="M${x} 100 Q${x - 2} 52 ${x + 14} 44 Q60 34 ${x + w - 14} 44 Q${x + w + 2} 52 ${x + w} 100 Z"/>`, box: [x + 6, 72, w - 12, 26],
      head: ears(a.tete === 'aucune' ? 'aucune' : a.tete, 60, 46, 34, c1, c2, st) + `<rect x="46" y="54" width="28" height="12" rx="6" fill="${shade(c1, 0.55)}"/>` + eyes(60, 60, 14, mood, false, c2),
    };
  },
  serpent(a, mood, id) {
    const { c1, c2 } = a, st = a.stade, F = `url(#g${id})`;
    const seg = [[30, 100, 13], [44, 104, 15], [60, 102, 16], [74, 94, 15], [78, 80, 14], [72, 68, 12]];
    return {
      back: tail(a.queue, 26, 100, c1, c2, st),
      body: seg.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r + 2}" ry="${r}" fill="${F}" stroke="${L}" stroke-width="3"/>`).join('')
        + seg.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y + r * 0.35}" rx="${r * 0.7}" ry="${r * 0.35}" fill="${shade(c1, 1.35)}" opacity=".5"/>`).join(''),
      clip: seg.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r + 2}" ry="${r}"/>`).join(''), box: [22, 86, 64, 22],
      head: ears(a.tete, 62, 40, 22, c1, c2, st) + `<ellipse cx="62" cy="52" rx="${20 + st}" ry="16" fill="${F}" stroke="${L}" stroke-width="3.5"/>` + eyes(60, 50, 16, mood, false, c2)
        + `<path d="M54 60 q8 5 16 0" stroke="${L}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M62 62 l0 6 l-2 3 M62 68 l2 3" stroke="#c04050" stroke-width="1.6" fill="none"/>`,
    };
  },
  lanterne(a, mood, id) {
    const { c1, c2 } = a, st = a.stade;
    const h = 44 + st * 6, top = 100 - h;
    return {
      back: `<ellipse cx="60" cy="${top + h / 2}" rx="${40 + st * 4}" ry="${34 + st * 4}" fill="url(#h${id})"/>`,
      body: `<path d="M50 100 v8 M70 100 v8" stroke="${L}" stroke-width="4" stroke-linecap="round"/>`
        + `<path d="M48 ${top - 4} q12 -16 24 0" stroke="${L}" stroke-width="3" fill="none"/>`
        + `<path d="M40 ${top + 6} L44 ${top - 4} H76 L80 ${top + 6} Z" fill="${c1}" stroke="${L}" stroke-width="3" stroke-linejoin="round"/>`
        + `<rect x="40" y="${top + 6}" width="40" height="${h - 12}" rx="10" fill="url(#k${id})" stroke="${L}" stroke-width="3.5"/>`
        + `<path d="M60 ${top + 6} V${top + h - 6}" stroke="${shade(c1, 0.8)}" stroke-width="2" opacity=".5"/>`
        + `<path d="M38 ${top + h - 6} H82 L78 ${top + h + 2} H42 Z" fill="${c1}" stroke="${L}" stroke-width="3" stroke-linejoin="round"/>`,
      clip: `<rect x="40" y="${top + 6}" width="40" height="${h - 12}" rx="10"/>`, box: [42, top + 8, 36, h - 16],
      head: ears(a.tete, 60, top - 6, 26, c1, c2, st) + eyes(60, top + h / 2 - 2, 14, mood, true, '#8a6a20'),
      defs: `<radialGradient id="k${id}" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#fffbe8"/><stop offset=".55" stop-color="${c2}"/><stop offset="1" stop-color="${shade(c2, 0.6)}"/></radialGradient>`
        + `<radialGradient id="h${id}"><stop offset="0" stop-color="${c2}" stop-opacity=".45"/><stop offset="1" stop-color="${c2}" stop-opacity="0"/></radialGradient>`,
    };
  },
};

// Écho complet en SVG. mood : '' | 'ko'
export function echoSvg(D, sp, mood = '', irise = false) {
  const S = D.echos[sp];
  const a = { ...S.art, stade: S.stade };
  const id = 'e' + (++UID);
  const b = (BODIES[a.corps] || BODIES.quad)(a, mood, id);
  const scale = 0.86 + a.stade * 0.06;
  const filt = irise ? ' style="filter:hue-rotate(160deg) saturate(1.3)"' : '';
  return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"${filt}><defs>${grad('g' + id, a.c1)}${b.defs || ''}<clipPath id="c${id}">${b.clip}</clipPath></defs>`
    + `<g transform="translate(60 112) scale(${scale}) translate(-60 -112)">${b.back}${b.body}<g clip-path="url(#c${id})">${pattern(a.motif, a.c2, b.box)}</g>${b.head}</g></svg>`;
}
const URLC = {};
export function echoUrl(D, sp, mood = '', irise = false) {
  const k = sp + mood + (irise ? '*' : '');
  if (!URLC[k]) URLC[k] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(echoSvg(D, sp, mood, irise));
  return URLC[k];
}
export function echoImg(D, sp, mood = '', irise = false, cls = 'eimg') {
  return `<img class="${cls}" alt="" draggable="false" src="${echoUrl(D, sp, mood, irise)}">`;
}

// ------------------------------------------------------------------ icônes de types (forme distincte par type)
const GLYPH = {
  braise: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 1 1 2 2 2 3 1-2 1-4 1-7z"/>',
  maree: '<path d="M12 3c3 5 6 8 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12z"/>',
  seve: '<path d="M5 19C5 10 10 5 19 5c0 9-5 14-14 14zM5 19l8-8" stroke="#fff" stroke-width="0"/><path d="M6 18l8-8" stroke="currentColor" stroke-width="1.6"/>',
  orage: '<path d="M13 2L5 14h6l-2 8 8-12h-6z"/>',
  givre: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"/>',
  roche: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/>',
  vent: '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h8" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"/>',
  venin: '<circle cx="12" cy="14" r="6"/><circle cx="8" cy="6" r="2.2"/><circle cx="15" cy="4.5" r="1.6"/>',
  ombre: '<path d="M15 3a9 9 0 1 0 6 15A7 7 0 0 1 15 3z"/>',
  lueur: '<path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z"/>',
  brume: '<path d="M3 8q3-3 6 0t6 0 6 0M3 13q3-3 6 0t6 0 6 0M3 18q3-3 6 0t6 0 6 0" stroke="#fff" stroke-width="2.2" stroke-linecap="round" fill="none"/>',
};
export function typeIcon(D, t, size = 22) {
  const T = D.types[t];
  return `<span class="ticon" title="${T.nom}" style="background:${T.couleur};width:${size}px;height:${size}px"><svg viewBox="0 0 24 24" fill="#fff" color="#fff">${GLYPH[t] || ''}</svg></span>`;
}
export function typeChip(D, t) { return `<span class="tchip" style="--c:${D.types[t].couleur}">${typeIcon(D, t, 16)}${D.types[t].nom}</span>`; }

// ------------------------------------------------------------------ personnages (canvas)
export function drawPerson(c, px, py, s, dir, step, look) {
  const k = look.petit ? 0.82 : 1; s *= k;
  c.save(); c.translate(px, py + (1 - k) * s * 0.4);
  c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, s * 0.42, s * 0.28, s * 0.09, 0, 0, 7); c.fill();
  const leg = step ? s * 0.06 : 0;
  c.fillStyle = '#2a2530';
  c.fillRect(-s * 0.13, s * 0.18 - (step === 1 ? leg : 0), s * 0.1, s * 0.24);
  c.fillRect(s * 0.03, s * 0.18 - (step === 2 ? leg : 0), s * 0.1, s * 0.24);
  // manteau
  c.fillStyle = look.manteau; c.strokeStyle = L; c.lineWidth = s * 0.045;
  c.beginPath(); c.moveTo(-s * 0.2, -s * 0.06); c.lineTo(s * 0.2, -s * 0.06); c.lineTo(s * 0.26, s * 0.3); c.lineTo(-s * 0.26, s * 0.3); c.closePath(); c.fill(); c.stroke();
  if (dir !== 'up') { c.strokeStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.moveTo(0, -s * 0.04); c.lineTo(0, s * 0.28); c.stroke(); }
  if (look.insigne && dir !== 'up') { c.fillStyle = look.insigne; c.beginPath(); c.arc(-s * 0.1, s * 0.04, s * 0.04, 0, 7); c.fill(); }
  // tête
  const hx = dir === 'left' ? -s * 0.04 : dir === 'right' ? s * 0.04 : 0;
  if (look.capuche) { c.fillStyle = look.capuche; c.strokeStyle = L; c.beginPath(); c.arc(0, -s * 0.24, s * 0.25, 0, 7); c.fill(); c.stroke(); }
  c.fillStyle = dir === 'up' ? look.cheveux : look.peau; c.strokeStyle = L; c.lineWidth = s * 0.04;
  c.beginPath(); c.arc(hx, -s * 0.24, s * 0.19, 0, 7); c.fill(); c.stroke();
  if (dir !== 'up') {
    c.fillStyle = look.cheveux; c.beginPath(); c.arc(hx, -s * 0.29, s * 0.18, Math.PI * 1.02, Math.PI * 1.98); c.fill();
    c.fillStyle = L;
    const ex = dir === 'left' ? [-s * 0.1] : dir === 'right' ? [s * 0.1] : [-s * 0.065, s * 0.065];
    ex.forEach(e => { c.fillRect(hx + e - s * 0.018, -s * 0.24, s * 0.036, s * 0.05); });
    if (look.barbe) { c.fillStyle = look.cheveux; c.beginPath(); c.arc(hx, -s * 0.15, s * 0.1, 0, Math.PI); c.fill(); }
  }
  c.restore();
}
export const JOUEUR = {
  a: { manteau: '#4a5a6a', peau: '#e8c4a0', cheveux: '#3a2820', insigne: '#c9a646' },
  b: { manteau: '#6a4a3a', peau: '#c89070', cheveux: '#1a1414', insigne: '#c9a646' },
  c: { manteau: '#3e5a4a', peau: '#f0d4b8', cheveux: '#a86a3a', insigne: '#c9a646' },
};
