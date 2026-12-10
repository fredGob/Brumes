// Monde vu de dessus : tuiles dessinées par le code, voile de brume animé, cycle jour et nuit,
// déplacement au toucher (chemin le plus court), PNJ, dresseurs qui repèrent le joueur, rencontres.
import { C, $, wait, isNight, toast } from './ctx.js';
import { drawPerson, JOUEUR } from './art.js';
import { sfx, hit, music } from '../audio.js';
import { say, narrate, runNamed, dialogOpen, advance, hooks as SH } from './script.js';
import { persist, healAll, updateHud, addItem, zoneLevel, levelCap } from './game.js';
import { newEcho } from '../engine/creature.js';

const WALK = new Set(['.', ',', '=', 'p', 'b', 'f', 'c', 'A', 'n', 'v', 'g']);
const GRASS = { ',': 'herbes', 'n': 'roseaux', 'v': 'vase' };
// obstacles de terrain : un Écho du bon type dans l'équipe suffit (spec : « Obstacles de terrain »)
const OBST = { '~': 'maree', 'W': null, 'R': 'roche', 'Y': 'braise' };
export function teamHasType(t) { return !!C.G && C.G.equipe.some(m => m.hp > 0 && C.D.echos[m.sp].types.includes(t)); }
export function sceauHere(id = MAP?.id) { return C.D.monde.sceaux[id] || null; }
export function sceauBroken(id = MAP?.id) { const s = sceauHere(id); return !!(s && C.G.flags[s.drapeau]); }
const cv = $('cv'), ctx = cv.getContext('2d');
let T = 40, VW = 0, VH = 0, DPR = 1, tileCache = {};
let MAP = null;
export const P = { x: 0, y: 0, fx: 0, fy: 0, dir: 'down', moving: false, t: 0, from: null };
let path = [], faceTo = null, held = null, tapMark = null, CAM = { x: 0, y: 0 }, lastZone = '', bubble = null;
export const hooks = { battle: null, trainerBattle: null, openReserve: null };

export function currentMap() { return MAP; }
export function setMap(id) { MAP = C.D.monde.cartes[id]; MAP.id = id; tileCache = {}; }
export function placePlayer(x, y, dir) { P.x = P.fx = x; P.y = P.fy = y; P.dir = dir || P.dir; P.moving = false; path = []; faceTo = null; held = null; }

// ------------------------------------------------------------------ entités
function npcsHere() { return C.D.monde.pnj.filter(n => n.carte === MAP.id); }
function itemsHere() { return C.D.monde.objets_sol.filter(o => o.carte === MAP.id && !C.G.sol[o.id]); }
function npcAt(x, y) { return npcsHere().find(n => n.x === x && n.y === y); }
function itemAt(x, y) { return itemsHere().find(o => o.x === x && o.y === y); }
function tileAt(x, y) {
  if (x < 0 || y < 0 || x >= MAP.l || y >= MAP.h) return null;
  const t = MAP.tuiles[y][x];
  return (t === 'R' || t === 'Y') && C.G?.ouvert?.[MAP.id + ':' + x + ',' + y] ? '.' : t;
}
function passable(t) { return WALK.has(t) || (t === '~' && teamHasType('maree')); }
function walkable(x, y) { const t = tileAt(x, y); return !!t && passable(t) && !npcAt(x, y) && !itemAt(x, y); }

// ------------------------------------------------------------------ tuiles
function rnd(x, y, k) { const s = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); }
function grass(c, x, y, s, base = '#56654a') {
  c.fillStyle = base; c.fillRect(0, 0, s, s);
  c.fillStyle = 'rgba(30,40,20,.22)';
  for (let i = 0; i < 4; i++) c.fillRect(rnd(x, y, i) * s * 0.9, rnd(x, y, i + 5) * s * 0.9, s * 0.05, s * 0.1);
  c.fillStyle = 'rgba(160,170,120,.12)';
  for (let i = 0; i < 2; i++) c.fillRect(rnd(x, y, i + 9) * s * 0.9, rnd(x, y, i + 12) * s * 0.9, s * 0.04, s * 0.08);
}
function blades(c, s, col, base) {
  c.fillStyle = base; c.fillRect(0, 0, s, s);
  c.strokeStyle = col; c.lineWidth = s * 0.06; c.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const bx = s * (0.14 + i * 0.24), by = s * (0.55 + (i % 2) * 0.32);
    c.beginPath(); c.moveTo(bx - s * 0.07, by); c.lineTo(bx - s * 0.12, by - s * 0.34);
    c.moveTo(bx, by); c.lineTo(bx + s * 0.01, by - s * 0.42); c.moveTo(bx + s * 0.07, by); c.lineTo(bx + s * 0.13, by - s * 0.3); c.stroke();
  }
}
function drawTile(c, ch, x, y, s) {
  const L = '#18161c';
  switch (ch) {
    case '.': grass(c, x, y, s); break;
    case ',': blades(c, s, '#33432a', '#4a5b3d'); break;
    case 'n': c.fillStyle = '#495a4c'; c.fillRect(0, 0, s, s); c.strokeStyle = '#7a8a58'; c.lineWidth = s * 0.05;
      for (let i = 0; i < 5; i++) { const bx = s * (0.1 + i * 0.2); c.beginPath(); c.moveTo(bx, s * 0.95); c.lineTo(bx + s * 0.03, s * (0.2 + rnd(x, y, i) * 0.2)); c.stroke(); c.fillStyle = '#5a4030'; c.fillRect(bx - s * 0.02, s * (0.18 + rnd(x, y, i) * 0.2), s * 0.06, s * 0.14); } break;
    case '=': c.fillStyle = '#857a64'; c.fillRect(0, 0, s, s); c.fillStyle = 'rgba(40,30,20,.2)';
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(rnd(x, y, i) * s, rnd(x, y, i + 3) * s, s * 0.04, 0, 7); c.fill(); } break;
    case 'p': c.fillStyle = '#6c6862'; c.fillRect(0, 0, s, s); c.strokeStyle = 'rgba(20,20,20,.35)'; c.lineWidth = s * 0.03;
      c.strokeRect(s * 0.02, s * 0.02, s * 0.46, s * 0.46); c.strokeRect(s * 0.52, s * 0.02, s * 0.46, s * 0.46); c.strokeRect(s * 0.27, s * 0.52, s * 0.46, s * 0.46); c.strokeRect(-s * 0.23, s * 0.52, s * 0.46, s * 0.46); c.strokeRect(s * 0.77, s * 0.52, s * 0.46, s * 0.46); break;
    case 'b': c.fillStyle = '#3a5a6a'; c.fillRect(0, 0, s, s); c.fillStyle = '#6a5038'; c.fillRect(s * 0.04, 0, s * 0.92, s);
      c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = s * 0.03; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(s * 0.04, s * i / 4); c.lineTo(s * 0.96, s * i / 4); c.stroke(); } break;
    case 'f': grass(c, x, y, s); c.strokeStyle = '#6e8a4c'; c.lineWidth = s * 0.05;
      for (let i = 0; i < 3; i++) { const bx = s * (0.2 + i * 0.3), by = s * (0.7 + rnd(x, y, i) * 0.2); c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx - s * 0.12, by - s * 0.3, bx - s * 0.2, by - s * 0.32); c.stroke(); c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx + s * 0.1, by - s * 0.3, bx + s * 0.18, by - s * 0.34); c.stroke(); }
      c.fillStyle = '#b8a8c8'; c.beginPath(); c.arc(rnd(x, y, 7) * s, rnd(x, y, 8) * s * 0.5 + s * 0.2, s * 0.05, 0, 7); c.fill(); break;
    case 'c': c.fillStyle = '#6a5a40'; c.fillRect(0, 0, s, s); c.strokeStyle = '#4e4230'; c.lineWidth = s * 0.07;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(0, s * (0.2 + i * 0.3)); c.lineTo(s, s * (0.2 + i * 0.3)); c.stroke(); }
      c.fillStyle = '#8a9a5a'; for (let i = 0; i < 4; i++) c.fillRect(s * (0.1 + i * 0.25), s * (0.1 + (i % 3) * 0.3), s * 0.06, s * 0.08); break;
    case 'A': c.fillStyle = (x + y) % 2 ? '#5a5a64' : '#52525c'; c.fillRect(0, 0, s, s); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = s * 0.03; c.strokeRect(0, 0, s, s); break;
    case 'T': grass(c, x, y, s, '#4a5840'); c.fillStyle = '#3a2c22'; c.fillRect(s * 0.42, s * 0.58, s * 0.16, s * 0.36);
      c.fillStyle = '#26342a'; c.beginPath(); c.arc(s * 0.5, s * 0.42, s * 0.44, 0, 7); c.fill();
      c.fillStyle = '#324434'; c.beginPath(); c.arc(s * 0.4, s * 0.34, s * 0.24, 0, 7); c.fill();
      c.fillStyle = 'rgba(140,160,120,.12)'; c.beginPath(); c.arc(s * 0.35, s * 0.28, s * 0.1, 0, 7); c.fill(); break;
    case '~': { c.fillStyle = '#34505e'; c.fillRect(0, 0, s, s); c.strokeStyle = 'rgba(190,215,225,.32)'; c.lineWidth = s * 0.04; c.lineCap = 'round';
      for (let i = 0; i < 2; i++) { const yy = s * (0.3 + i * 0.4), xx = s * rnd(x, y, i) * 0.4; c.beginPath(); c.moveTo(xx, yy); c.quadraticCurveTo(xx + s * 0.12, yy - s * 0.07, xx + s * 0.24, yy); c.quadraticCurveTo(xx + s * 0.36, yy + s * 0.07, xx + s * 0.48, yy); c.stroke(); } break; }
    case 'r': case 'R': grass(c, x, y, s); c.fillStyle = '#6e6a6a'; c.beginPath(); c.ellipse(s * 0.5, s * 0.6, s * 0.38, s * 0.3, 0, 0, 7); c.fill();
      c.fillStyle = '#8a8684'; c.beginPath(); c.ellipse(s * 0.42, s * 0.5, s * 0.16, s * 0.1, 0, 0, 7); c.fill();
      if (ch === 'R') { c.strokeStyle = L; c.lineWidth = s * 0.04; c.beginPath(); c.moveTo(s * 0.5, s * 0.32); c.lineTo(s * 0.44, s * 0.6); c.lineTo(s * 0.56, s * 0.85); c.stroke(); } break;
    case '#': grass(c, x, y, s); c.fillStyle = '#5a4634'; c.fillRect(0, s * 0.38, s, s * 0.1); c.fillRect(0, s * 0.62, s, s * 0.1); c.fillRect(s * 0.14, s * 0.24, s * 0.1, s * 0.62); c.fillRect(s * 0.66, s * 0.24, s * 0.1, s * 0.62); break;
    case 'K': c.fillStyle = '#43474f'; c.fillRect(0, 0, s, s); c.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 4; i++) c.fillRect(0, s * (0.1 + i * 0.25), s, s * 0.05);
      c.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 4; i++) c.fillRect(rnd(x, y, i) * s, s * (0.15 + i * 0.25), s * 0.2, s * 0.04); break;
    case 'H': c.fillStyle = '#857a68'; c.fillRect(0, 0, s, s); c.fillStyle = '#1e2026'; c.fillRect(s * 0.28, s * 0.25, s * 0.44, s * 0.4);
      c.fillStyle = 'rgba(230,190,110,.0)'; c.fillRect(s * 0.3, s * 0.27, s * 0.4, s * 0.36); c.strokeStyle = '#3a3026'; c.lineWidth = s * 0.05; c.strokeRect(s * 0.28, s * 0.25, s * 0.44, s * 0.4);
      c.beginPath(); c.moveTo(s * 0.5, s * 0.25); c.lineTo(s * 0.5, s * 0.65); c.stroke(); break;
    case 'D': c.fillStyle = '#857a68'; c.fillRect(0, 0, s, s); c.fillStyle = '#3e2c20'; c.fillRect(s * 0.22, s * 0.14, s * 0.56, s * 0.86);
      c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = s * 0.03; c.beginPath(); c.moveTo(s * 0.5, s * 0.14); c.lineTo(s * 0.5, s); c.stroke();
      c.fillStyle = '#c9a646'; c.beginPath(); c.arc(s * 0.66, s * 0.6, s * 0.04, 0, 7); c.fill(); break;
    case 'L': drawTile(c, 'p', x, y, s); c.fillStyle = '#5c5a58'; c.fillRect(s * 0.38, s * 0.45, s * 0.24, s * 0.5);
      c.fillStyle = '#6e6c6a'; c.fillRect(s * 0.28, s * 0.18, s * 0.44, s * 0.3); c.fillStyle = '#4a4846'; c.beginPath(); c.moveTo(s * 0.22, s * 0.2); c.lineTo(s * 0.5, s * 0.02); c.lineTo(s * 0.78, s * 0.2); c.fill();
      c.fillStyle = '#ffd88a'; c.fillRect(s * 0.38, s * 0.24, s * 0.24, s * 0.18); break;
    case 'S': grass(c, x, y, s); c.fillStyle = '#3e2c20'; c.fillRect(s * 0.45, s * 0.5, s * 0.1, s * 0.44); c.fillStyle = '#6a5038'; c.fillRect(s * 0.14, s * 0.18, s * 0.72, s * 0.36);
      c.strokeStyle = L; c.lineWidth = s * 0.03; c.strokeRect(s * 0.14, s * 0.18, s * 0.72, s * 0.36); break;
    case 'X': c.fillStyle = '#3e3e48'; c.fillRect(0, 0, s, s); c.fillStyle = '#4c4c58'; c.fillRect(s * 0.06, s * 0.06, s * 0.88, s * 0.42); c.fillRect(s * 0.06, s * 0.52, s * 0.88, s * 0.42);
      c.fillStyle = 'rgba(150,170,220,.12)'; c.fillRect(s * 0.3, s * 0.2, s * 0.06, s * 0.2); break;
    case 'O': drawTile(c, 'A', x, y, s); break;
    case 'M': c.fillStyle = '#6e665e'; c.fillRect(0, 0, s, s); c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = s * 0.03;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(0, s * i / 3); c.lineTo(s, s * i / 3); c.stroke(); } break;
    case 'W': drawTile(c, '~', x, y, s); break;
    case 'v': c.fillStyle = '#3e4a3a'; c.fillRect(0, 0, s, s); c.fillStyle = 'rgba(90,110,70,.5)';
      for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(rnd(x, y, i) * s, rnd(x, y, i + 4) * s, s * 0.14, s * 0.06, 0, 0, 7); c.fill(); }
      c.strokeStyle = '#6a7a48'; c.lineWidth = s * 0.05; for (let i = 0; i < 3; i++) { const bx = s * (0.2 + i * 0.3); c.beginPath(); c.moveTo(bx, s * 0.9); c.lineTo(bx + s * 0.05, s * (0.35 + rnd(x, y, i + 9) * 0.2)); c.stroke(); } break;
    case 'g': c.fillStyle = '#7c7468'; c.fillRect(0, 0, s, s); c.fillStyle = 'rgba(40,36,30,.25)';
      for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(rnd(x, y, i) * s, rnd(x, y, i + 6) * s, s * (0.03 + rnd(x, y, i + 12) * 0.04), 0, 7); c.fill(); } break;
    case 'Z': c.fillStyle = '#5e5850'; c.fillRect(0, 0, s, s); c.strokeStyle = 'rgba(20,18,16,.45)'; c.lineWidth = s * 0.04;
      c.beginPath(); c.moveTo(0, s * 0.35); c.lineTo(s * 0.4, s * 0.28); c.lineTo(s, s * 0.4); c.moveTo(0, s * 0.75); c.lineTo(s * 0.6, s * 0.7); c.lineTo(s, s * 0.8); c.moveTo(s * 0.4, s * 0.28); c.lineTo(s * 0.45, s * 0.7); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(0, 0, s, s * 0.1); break;
    case 'F': grass(c, x, y, s, '#34402f'); c.fillStyle = '#2a2018'; c.fillRect(s * 0.44, s * 0.55, s * 0.12, s * 0.4);
      c.fillStyle = '#1c2820'; c.beginPath(); c.moveTo(s * 0.5, s * 0.02); c.lineTo(s * 0.92, s * 0.66); c.lineTo(s * 0.08, s * 0.66); c.fill();
      c.fillStyle = '#26342a'; c.beginPath(); c.moveTo(s * 0.5, s * 0.12); c.lineTo(s * 0.76, s * 0.5); c.lineTo(s * 0.24, s * 0.5); c.fill(); break;
    case 'U': c.fillStyle = '#5a5a56'; c.fillRect(0, 0, s, s); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = s * 0.03;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(0, s * i / 3); c.lineTo(s, s * i / 3); c.stroke(); c.beginPath(); c.moveTo(s * ((i % 2) * 0.5 + 0.25), s * i / 3); c.lineTo(s * ((i % 2) * 0.5 + 0.25), s * (i + 1) / 3); c.stroke(); }
      c.fillStyle = 'rgba(90,120,70,.45)'; c.fillRect(0, s * 0.8, s, s * 0.2); c.fillRect(rnd(x, y, 1) * s * 0.7, 0, s * 0.18, s * 0.5); break;
    case 'Y': grass(c, x, y, s); c.strokeStyle = '#4a3428'; c.lineWidth = s * 0.06; c.lineCap = 'round';
      for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(s * rnd(x, y, i), s * 0.95); c.bezierCurveTo(s * rnd(x, y, i + 3), s * 0.2, s * rnd(x, y, i + 6), s * 0.6, s * rnd(x, y, i + 9), s * 0.05); c.stroke(); }
      c.fillStyle = '#7a2a3a'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(rnd(x, y, i + 20) * s, rnd(x, y, i + 24) * s, s * 0.04, 0, 7); c.fill(); } break;
    default: grass(c, x, y, s);
  }
}
function tileImg(x, y) {
  const k = x + ',' + y; if (tileCache[k]) return tileCache[k];
  const c = document.createElement('canvas'), s = Math.ceil(T * DPR); c.width = c.height = s;
  drawTile(c.getContext('2d'), tileAt(x, y), x, y, s);
  return (tileCache[k] = c);
}

// ------------------------------------------------------------------ brume et lumière
let mistTex = null;
function makeMist() {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const cx = Math.random() * s, cy = Math.random() * s, r = 60 + Math.random() * 120;
    for (const [dx, dy] of [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]]) {
      const g = x.createRadialGradient(cx + dx, cy + dy, 0, cx + dx, cy + dy, r);
      g.addColorStop(0, 'rgba(225,228,235,.55)'); g.addColorStop(1, 'rgba(225,228,235,0)');
      x.fillStyle = g; x.fillRect(cx + dx - r, cy + dy - r, r * 2, r * 2);
    }
  }
  return c;
}
function mistAlpha() {
  const a = { village: 0.16, prairie: 0.22, brume: 0.42, carriere: 0.18, foret: 0.5, marais: 0.46 }[MAP.ambiance] ?? 0.2;
  return sceauBroken() ? 0.1 : a;
}
let darkCv = null;
function drawLight(now) {
  const h = new Date().getHours();
  const night = isNight(), dusk = (h >= 18 && h < 20) || (h >= 6 && h < 7);
  if (dusk) { ctx.fillStyle = 'rgba(120,70,40,.13)'; ctx.fillRect(0, 0, VW, VH); }
  if (!night) return;
  if (!darkCv) darkCv = document.createElement('canvas');
  if (darkCv.width !== VW || darkCv.height !== VH) { darkCv.width = VW; darkCv.height = VH; }
  const d = darkCv.getContext('2d');
  d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, VW, VH);
  d.fillStyle = 'rgba(8,12,34,.55)'; d.fillRect(0, 0, VW, VH);
  d.globalCompositeOperation = 'destination-out';
  const light = (x, y, r, a) => { const g = d.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = g; d.fillRect(x - r, y - r, r * 2, r * 2); };
  light(P.fx * T - CAM.x + T / 2, P.fy * T - CAM.y + T / 2, T * 2.6, 0.75);
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.l; x++) {
    const t = MAP.tuiles[y][x];
    if (t === 'L') light(x * T - CAM.x + T / 2, y * T - CAM.y + T * 0.3, T * (2.4 + Math.sin(now / 400) * 0.1), 0.9);
    if (t === 'H' && (x + y) % 2 === 0) light(x * T - CAM.x + T / 2, y * T - CAM.y + T / 2, T * 1.1, 0.5);
    if (t === 'O' && !sceauBroken()) light(x * T - CAM.x + T / 2, y * T - CAM.y + T / 2, T * 2, 0.7);
  }
  ctx.drawImage(darkCv, 0, 0, VW, VH);
}

// ------------------------------------------------------------------ rendu
export function resize() {
  const w = $('world'); VW = w.clientWidth; VH = w.clientHeight; DPR = window.devicePixelRatio || 1;
  T = Math.max(34, Math.min(56, Math.floor(VW / 9)));
  cv.width = VW * DPR; cv.height = VH * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); tileCache = {};
}
function render(now) {
  // la caméra peut dépasser le bord de la carte pour que le joueur ne passe jamais sous le menu ou le bouton A
  const hud = document.querySelector('.hud'), wr = $('world').getBoundingClientRect();
  const padT = hud ? Math.max(0, hud.getBoundingClientRect().bottom - wr.top + 8) : 70, padB = 0;
  const camX = Math.max(0, Math.min(MAP.l * T - VW, P.fx * T + T / 2 - VW / 2));
  const camY = Math.max(-padT, Math.min(MAP.h * T - VH + padB, P.fy * T + T / 2 - VH / 2));
  CAM.x = MAP.l * T < VW ? (MAP.l * T - VW) / 2 : camX; CAM.y = MAP.h * T < VH ? (MAP.h * T - VH) / 2 : camY;
  ctx.fillStyle = '#1c2420'; ctx.fillRect(0, 0, VW, VH);
  const x0 = Math.max(0, Math.floor(CAM.x / T)), y0 = Math.max(0, Math.floor(CAM.y / T));
  const x1 = Math.min(MAP.l - 1, Math.ceil((CAM.x + VW) / T)), y1 = Math.min(MAP.h - 1, Math.ceil((CAM.y + VH) / T));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) ctx.drawImage(tileImg(x, y), Math.round(x * T - CAM.x), Math.round(y * T - CAM.y), T, T);
  // éléments animés : Sceau, roue du moulin
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = MAP.tuiles[y][x], sx = x * T - CAM.x, sy = y * T - CAM.y;
    if (t === 'O') {
      ctx.save(); ctx.translate(sx + T / 2, sy + T / 2);
      ctx.fillStyle = '#3a3a46'; ctx.beginPath(); ctx.arc(0, 0, T * 0.44, 0, 7); ctx.fill();
      const broken = sceauBroken();
      ctx.strokeStyle = broken ? '#555' : `rgba(150,190,255,${0.6 + Math.sin(now / 500) * 0.3})`; ctx.lineWidth = T * 0.05;
      ctx.beginPath(); for (let a = 0; a < 12; a += 0.2) { const r = T * 0.03 * a; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.stroke();
      if (broken) { ctx.strokeStyle = '#111'; ctx.beginPath(); ctx.moveTo(-T * 0.3, -T * 0.3); ctx.lineTo(0, 0); ctx.lineTo(T * 0.1, T * 0.4); ctx.stroke(); }
      ctx.restore();
    }
    if (t === 'W') {
      ctx.save(); ctx.translate(sx + T / 2, sy + T / 2); ctx.rotate(now / (sceauBroken() ? 3000 : 900));
      ctx.strokeStyle = '#4a3a2a'; ctx.lineWidth = T * 0.1; ctx.beginPath(); ctx.arc(0, 0, T * 0.42, 0, 7); ctx.stroke();
      for (let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(T * 0.45, 0); ctx.stroke(); }
      ctx.restore();
    }
  }
  if (tapMark && now - tapMark.t < 800) { const a = 1 - (now - tapMark.t) / 800; ctx.strokeStyle = `rgba(201,166,70,${a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(tapMark.x * T - CAM.x + T / 2, tapMark.y * T - CAM.y + T / 2, T * (0.25 + 0.2 * (1 - a)), 0, 7); ctx.stroke(); }
  // objets au sol
  for (const o of itemsHere()) {
    const sx = o.x * T - CAM.x + T / 2, sy = o.y * T - CAM.y + T / 2 + Math.sin(now / 300 + o.x) * 2;
    ctx.fillStyle = 'rgba(255,220,140,.18)'; ctx.beginPath(); ctx.arc(sx, sy, T * 0.32, 0, 7); ctx.fill();
    ctx.fillStyle = '#7a5a3a'; ctx.strokeStyle = '#18161c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(sx, sy + T * 0.06, T * 0.18, T * 0.14, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c9a646'; ctx.fillRect(sx - T * 0.04, sy - T * 0.12, T * 0.08, T * 0.08);
  }
  // personnages triés par profondeur
  const people = npcsHere().map(n => ({ x: n.x, y: n.y, dir: n.dirNow || n.dir, look: n.allure, step: 0 }));
  people.push({ x: P.fx, y: P.fy, dir: P.dir, look: JOUEUR[C.G.look] || JOUEUR.a, step: P.moving ? (Math.floor(P.t * 2) % 2 ? 1 : 2) : 0, me: true });
  people.sort((a, b) => a.y - b.y);
  for (const p of people) {
    const sx = p.x * T - CAM.x + T / 2, sy = p.y * T - CAM.y + T * 0.55;
    if (sx < -T || sy < -T || sx > VW + T || sy > VH + T) continue;
    drawPerson(ctx, sx, sy, T * 1.05, p.dir, p.step, p.look);
    if (p.me) { const t = tileAt(Math.round(p.x), Math.round(p.y)); if (GRASS[t]) { ctx.fillStyle = t === 'n' ? 'rgba(73,90,76,.92)' : 'rgba(74,91,61,.92)'; ctx.fillRect(sx - T / 2, sy + T * 0.14, T, T * 0.34); ctx.strokeStyle = t === 'n' ? '#7a8a58' : '#33432a'; ctx.lineWidth = T * 0.05; ctx.beginPath(); for (let i = 0; i < 4; i++) { const bx = sx - T * 0.36 + i * T * 0.24; ctx.moveTo(bx, sy + T * 0.46); ctx.lineTo(bx + T * 0.03, sy + T * 0.1); } ctx.stroke(); } }
  }
  if (bubble) { const sx = bubble.x * T - CAM.x + T / 2, sy = bubble.y * T - CAM.y - T * 0.2; ctx.fillStyle = '#f0e8d8'; ctx.strokeStyle = '#18161c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(sx - T * 0.2, sy - T * 0.5, T * 0.4, T * 0.5, 6) : ctx.rect(sx - T * 0.2, sy - T * 0.5, T * 0.4, T * 0.5); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#c8584a'; ctx.font = `bold ${T * 0.4}px serif`; ctx.textAlign = 'center'; ctx.fillText('!', sx, sy - T * 0.1); }
  // brume
  const ma = mistAlpha();
  if (ma > 0) {
    if (!mistTex) mistTex = makeMist();
    ctx.save(); ctx.globalAlpha = ma;
    const sc = 1.6, sz = 512 * sc;
    for (const [sp, k] of [[0.012, 1], [-0.008, 0.6]]) {
      const ox = ((now * sp - CAM.x * 0.6 * k) % sz + sz) % sz, oy = ((now * sp * 0.4 - CAM.y * 0.6 * k) % sz + sz) % sz;
      for (let yy = -oy; yy < VH; yy += sz) for (let xx = -ox; xx < VW; xx += sz) ctx.drawImage(mistTex, xx, yy, sz, sz);
    }
    ctx.restore();
  }
  drawLight(now);
  const tk = talkable(); $('bA').classList.toggle('call', !!tk && !C.busy && !P.moving);
}

// ------------------------------------------------------------------ déplacement
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const dirName = (dx, dy) => dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up';
let lastT = performance.now();
function loop(now) {
  const dt = Math.min(50, now - lastT); lastT = now;
  const visible = C.G && MAP && !$('title').classList.contains('on') && !$('battle').classList.contains('on');
  if (visible && !C.busy) {
    if (P.moving) {
      P.t += dt / 165;
      if (P.t >= 1) { P.moving = false; P.fx = P.x; P.fy = P.y; arrived(); }
      else { P.fx = P.from[0] + (P.x - P.from[0]) * P.t; P.fy = P.from[1] + (P.y - P.from[1]) * P.t; }
    }
    if (!P.moving && !C.busy) {
      let step = null;
      if (path.length) step = path.shift(); else if (held) step = [P.x + held[0], P.y + held[1]];
      if (step) {
        const dx = step[0] - P.x, dy = step[1] - P.y; P.dir = dirName(dx, dy);
        if (walkable(step[0], step[1])) { P.from = [P.x, P.y]; P.x = step[0]; P.y = step[1]; P.moving = true; P.t = 0; }
        else path = [];
      } else if (faceTo) { const dx = faceTo[0] - P.x, dy = faceTo[1] - P.y; if (Math.abs(dx) + Math.abs(dy) === 1) P.dir = dirName(dx, dy); faceTo = null; }
    }
  }
  if (visible && !document.querySelector('.ov.on')) { try { render(now); } catch (e) { console.error(e); } }
  requestAnimationFrame(loop);
}
export function startLoop() { requestAnimationFrame(loop); }

export function showZone(t) { const z = $('zone'); z.textContent = t; z.classList.add('on'); clearTimeout(showZone.tm); showZone.tm = setTimeout(() => z.classList.remove('on'), 2200); }

async function arrived() {
  C.G.x = P.x; C.G.y = P.y; C.G.dir = P.dir;
  // sorties sur les quatre bords
  if (P.y === 0 && MAP.nord) return exitTo('nord');
  if (P.y === MAP.h - 1 && MAP.sud) return exitTo('sud');
  if (P.x === 0 && MAP.ouest) return exitTo('ouest');
  if (P.x === MAP.l - 1 && MAP.est) return exitTo('est');
  if (await checkSight()) return;
  const t = tileAt(P.x, P.y);
  if (GRASS[t] && C.G.equipe.some(m => m.hp > 0) && C.rng.chance(0.1)) {
    const z = MAP.rencontres?.[GRASS[t]];
    if (z) { path = []; held = null; faceTo = null; await wildEncounter(z); return; }
  }
}
async function exitTo(dir) {
  const ex = MAP[dir];
  if (ex.requiert && !C.G.flags[ex.requiert]) {
    C.busy = true; path = []; held = null;
    await say(ex.refus || ['Tu ne peux pas aller par là pour le moment.']);
    const [bx, by, bd] = { nord: [0, 1, 'down'], sud: [0, -1, 'up'], ouest: [1, 0, 'right'], est: [-1, 0, 'left'] }[dir];
    placePlayer(P.x + bx, P.y + by, bd); C.G.x = P.x; C.G.y = P.y;
    C.busy = false; return;
  }
  const to = C.D.monde.cartes[ex.vers];
  const [nx, ny, nd] = ex.pos ? [ex.pos[0], ex.pos[1], ex.dir || 'down']
    : { nord: [P.x, to.h - 2, 'up'], sud: [P.x, 1, 'down'], ouest: [to.l - 2, P.y, 'left'], est: [1, P.y, 'right'] }[dir];
  await enterMap(ex.vers, nx, ny, nd);
}
export async function enterMap(id, x, y, dir) {
  $('flash').classList.remove('go'); void $('flash').offsetWidth; $('flash').classList.add('go');
  setMap(id); placePlayer(x, y, dir); music.play(MAP.musique || 'vallee');
  C.G.carte = id; C.G.x = x; C.G.y = y; C.G.dir = dir;
  if (lastZone !== id) { lastZone = id; showZone(MAP.nom); }
  persist(true);
}

// ------------------------------------------------------------------ toucher, clavier, bouton A
function findPath(tx, ty) {
  const goals = new Set(); let face = null;
  if (walkable(tx, ty)) goals.add(tx + ',' + ty);
  else { face = [tx, ty]; for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const x = tx + dx, y = ty + dy; if (walkable(x, y) || (x === P.x && y === P.y)) goals.add(x + ',' + y); } }
  if (!goals.size) return null;
  if (goals.has(P.x + ',' + P.y)) return { steps: [], face };
  const prev = new Map([[P.x + ',' + P.y, null]]), q = [[P.x, P.y]];
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (prev.has(k) || !walkable(nx, ny)) continue;
      prev.set(k, x + ',' + y);
      if (goals.has(k)) { const steps = []; let c = k; while (c && c !== P.x + ',' + P.y) { steps.unshift(c.split(',').map(Number)); c = prev.get(c); } return { steps, face }; }
      q.push([nx, ny]);
    }
  }
  return null;
}
$('world').addEventListener('pointerdown', e => {
  if (!C.G || $('title').classList.contains('on')) return;
  if (e.target.closest('button') || e.target.closest('.dlg')) return;
  if (dialogOpen()) { advance(); return; }
  if (C.busy) return;
  const r = cv.getBoundingClientRect();
  const tx = Math.floor((e.clientX - r.left + CAM.x) / T), ty = Math.floor((e.clientY - r.top + CAM.y) / T);
  if (tx < 0 || ty < 0 || tx >= MAP.l || ty >= MAP.h) return;
  const res = findPath(tx, ty);
  tapMark = { x: tx, y: ty, t: performance.now() };
  if (!res) { sfx.bump(); return; }
  path = res.steps; faceTo = res.face; held = null; sfx.step();
});
const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
addEventListener('keydown', e => {
  if (!C.G) return;
  if (KEYS[e.key]) { e.preventDefault(); held = KEYS[e.key]; path = []; }
  if (e.key === ' ' || e.key === 'Enter') { if (document.querySelector('.ov.on') || $('battle').classList.contains('on')) return; e.preventDefault(); if (!advance()) interact(); }
});
addEventListener('keyup', e => { if (KEYS[e.key]) held = null; });
$('bA').addEventListener('pointerdown', e => { e.preventDefault(); $('bA').classList.add('press'); if (!advance()) interact(); });
['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => $('bA').addEventListener(ev, () => $('bA').classList.remove('press')));

function facing() { const [dx, dy] = DIRS[P.dir]; return [P.x + dx, P.y + dy]; }
function talkable() {
  if (!MAP || !C.G) return null;
  const [fx, fy] = facing(); const t = tileAt(fx, fy);
  if (npcAt(fx, fy) || itemAt(fx, fy) || ['S', 'D', 'L', 'O'].includes(t)) return [fx, fy];
  return null;
}
async function interact() {
  if (C.busy || P.moving || !MAP) return;
  const [fx, fy] = facing(), t = tileAt(fx, fy), key = fx + ',' + fy;
  C.busy = true;
  try {
    const n = npcAt(fx, fy);
    if (n) {
      n.dirNow = { up: 'down', down: 'up', left: 'right', right: 'left' }[P.dir];
      if (n.script) await runNamed(n.script);
      else if (n.dresseur) await trainerTalk(n);
      n.dirNow = null;
      return;
    }
    const it = itemAt(fx, fy);
    if (it) { C.G.sol[it.id] = 1; const k = addItem(it.objet, it.n); sfx.heal(); await say(`Tu ramasses <b>${C.D.objets[it.objet].nom}</b>${it.n > 1 ? ' ×' + it.n : ''}.` + (k < it.n ? ' (Sac plein pour cet objet.)' : '')); return; }
    if (t === 'S') { await say(MAP.panneaux?.[key] || ['Le panneau est illisible.'], 'Panneau'); return; }
    if (t === 'D') { await say(MAP.portes?.[key] || ['La porte est fermée.']); return; }
    if (t === 'L') { await halte(); return; }
    if (t === 'O') { const s = C.D.monde.sceaux[MAP.id]; if (s) await runNamed(s.script); return; }
    if (t === '~' || t === 'W') { await say(['L\'eau est froide et trouble. Un Écho Marée pourrait peut-être la traverser.']); return; }
    if (t === 'R' || t === 'Y') await obstacle(fx, fy, t);
  } finally { C.busy = false; persist(); updateHud(); }
}
async function obstacle(x, y, t) {
  const need = OBST[t], m = C.G.equipe.find(e => e.hp > 0 && C.D.echos[e.sp].types.includes(need));
  if (!m) { await say([t === 'R' ? 'Un rocher fendu barre le passage. Un Écho Roche pourrait le briser.' : 'Des ronces épaisses barrent le passage. Un Écho Braise pourrait les brûler.']); return; }
  const nom = C.D.echos[m.sp].nom;
  C.G.ouvert = C.G.ouvert || {}; C.G.ouvert[MAP.id + ':' + x + ',' + y] = 1; tileCache = {};
  hit(true); await say([t === 'R' ? `${nom} fracasse le rocher.` : `${nom} brûle les ronces. Le passage est libre.`]);
}
async function halte() {
  C.G.halte = { carte: MAP.id, x: P.x, y: P.y };
  C.G.haltes = C.G.haltes || {};
  const fresh = !C.G.haltes[MAP.id]; C.G.haltes[MAP.id] = [P.x, P.y];
  await runNamed('halte');
  if (fresh && Object.keys(C.G.haltes).length > 1) await say(['Cette halte est maintenant un point de voyage.']);
  // menu de la halte : réserve et voyage rapide entre les haltes activées
  const autres = Object.keys(C.G.haltes).filter(k => k !== MAP.id && C.D.monde.cartes[k]);
  const opts = [['Repartir', null]];
  if (C.G.reserve.length || C.G.equipe.length > 1) opts.push(['Gérer la réserve', 'reserve']);
  for (const k of autres) opts.push(['Voyager : ' + C.D.monde.cartes[k].nom, k]);
  if (opts.length === 1) return;
  const i = await SH.choice('Que fais-tu à la halte ?', opts.map(o => o[0]));
  const v = opts[i]?.[1];
  if (v === 'reserve') await hooks.openReserve(true);
  else if (v) { const [x, y] = C.G.haltes[v]; C.G.halte = { carte: v, x, y }; await enterMap(v, x, y, 'down'); }
}

// ------------------------------------------------------------------ dresseurs et rencontres
function inSight(n) {
  const [dx, dy] = DIRS[n.dir];
  for (let i = 1; i <= (n.vue || 0); i++) {
    const x = n.x + dx * i, y = n.y + dy * i;
    if (x === P.x && y === P.y) return true;
    const t = tileAt(x, y); if (!t || !WALK.has(t) || npcAt(x, y)) return false;
  }
  return false;
}
async function checkSight() {
  const n = npcsHere().find(n => n.dresseur && n.vue && !C.G.dresseurs[n.dresseur] && inSight(n));
  if (!n) return false;
  C.busy = true; path = []; held = null; faceTo = null;
  bubble = { x: n.x, y: n.y }; sfx.encounter(); await wait(700); bubble = null;
  P.dir = dirName(n.x - P.x, n.y - P.y);
  try { await trainerTalk(n); } finally { C.busy = false; }
  return true;
}
async function trainerTalk(n) {
  const T = C.D.monde.dresseurs[n.dresseur];
  if (C.G.dresseurs[n.dresseur]) { await say(T.apres.length ? T.apres : T.victoire, n.nom); return; }
  await say(T.avant, n.nom);
  await hooks.trainerBattle(n.dresseur);
}
async function wildEncounter(z) {
  const night = isNight();
  const table = z.table.filter(e => !e[2] || (e[2] === 'nuit' && night)).map(e => [e[0], e[1]]);
  const sp = C.rng.weighted(table);
  const lvl = C.rng.int(z.niveaux[0], z.niveaux[1]);
  C.busy = true;
  try { await hooks.battle({ kind: 'wild', foe: [newEcho(C.D, sp, lvl, C.rng)], ambiance: MAP.ambiance, meteo: MAP.meteo }); }
  finally { C.busy = false; }
}

// défaite : retour à la dernière halte
export async function blackout() {
  const h = C.G.halte, perte = Math.floor(C.G.eclats * 0.1);
  C.G.eclats -= perte;
  healAll();
  await enterMap(h.carte, h.x, h.y, 'up');
  await narrate([`Tu reprends connaissance près de la halte. Tu as perdu ${perte} Éclats dans la fuite.`, 'Ton équipe s\'est reposée.']);
  updateHud(); persist(true);
}
export { levelCap, zoneLevel };
