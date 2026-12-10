// Simulateur d'équilibrage : fait jouer des milliers de combats IA contre IA.
// Usage : node tools/simulate.mjs [niveau=12] [combats_par_paire=40]
// 1) tournoi 1 contre 1 entre toutes les espèces : taux de victoire par Écho
// 2) difficulté du Gardien du Sceau 1 contre des équipes de joueur plausibles
import { readFileSync } from 'node:fs';
import { makeRng } from '../js/engine/rng.js';
import { newEcho } from '../js/engine/creature.js';
import { createBattle, resolveTurn, forcedSwitch, aiAction, MOI } from '../js/engine/battle.js';

const D = JSON.parse(readFileSync(new URL('../data/jeu.json', import.meta.url)));
const LV = +(process.argv[2] || 12), N = +(process.argv[3] || 40);
const rng = makeRng(2026);

function run(teamA, teamB, iaB = 'tactique', objets = []) {
  const st = createBattle({ D, kind: 'trainer', rng, player: { team: teamA }, foe: { team: teamB, nom: 'B', ia: iaB, objets }, zoneLevel: 60, cap: 60 });
  st.sides[MOI].ia = 'tactique';
  for (let t = 0; t < 200 && !st.result; t++) {
    if (st.needSwitch) { forcedSwitch(st, st.sides[MOI].team.findIndex(m => m.hp > 0)); continue; }
    resolveTurn(st, aiAction(st, MOI));
  }
  return { win: st.result === 'win', tours: st.tour };
}

// --- 1. tournoi
const species = D.ordre;
const score = Object.fromEntries(species.map(s => [s, { w: 0, n: 0 }]));
let tours = 0, combats = 0;
for (const a of species) for (const b of species) {
  if (a >= b || process.env.SANS_TOURNOI) continue;
  for (let i = 0; i < N; i++) {
    const r = run([newEcho(D, a, LV, rng)], [newEcho(D, b, LV, rng)]);
    score[a].n++; score[b].n++; (r.win ? score[a] : score[b]).w++; tours += r.tours; combats++;
  }
}
if (!process.env.SANS_TOURNOI) {
const rows = species.map(s => [s, score[s].w / score[s].n]).sort((x, y) => y[1] - x[1]);
console.log(`\nTournoi 1 contre 1, niveau ${LV}, ${combats} combats, ${(tours / combats).toFixed(1)} tours en moyenne`);
for (const [s, w] of rows) console.log(`${D.echos[s].nom.padEnd(12)} ${(w * 100).toFixed(0).padStart(3)} %  ${'█'.repeat(Math.round(w * 30))}${w > 0.75 ? '  ← trop fort ?' : w < 0.25 ? '  ← trop faible ?' : ''}`);

}
// --- 2. Gardiens : équipe de départ + Échos de la zone, au plafond de niveau
// « préparée » = on ajoute un Écho qui exploite la faiblesse du Gardien
const GARDIENS = [
  { id: 'aubin', cap: 13, n: 3, pool: ['pailleron', 'piaflin', 'etincelot', 'caillouche', 'fielotte', 'bourbelle', 'moussard'], prep: 'etincelot' },
  { id: 'helene', cap: 17, n: 4, pool: ['meulard', 'bourrasque', 'taupiot', 'cliquet', 'cendrille', 'caillouche', 'fielotte', 'bourbelle', 'moussard', 'lanterneau', 'etincelot'], prep: process.env.PREP2 || 'moussard' },
  { id: 'mathilde', cap: 23, n: 5, pool: ['meulard', 'bourrasque', 'fouilleur', 'cendrille', 'coassard', 'vasard', 'lanterneau', 'saulnier', 'nymphea', 'givrelle', 'ombrin', 'moussard', 'cliquet'], prep: process.env.PREP3 || 'foudrail' },
];
const EVO = { mechelot: { 18: 'brasero' }, gouttelin: { 20: 'ressac' }, bourgeon: { 17: 'ronceval' } };
const starterAt = (sp, l) => { const e = EVO[sp]; const k = Object.keys(e).filter(x => l >= +x).pop(); return k ? e[k] : sp; };
for (const G of GARDIENS) {
  const A = D.monde.dresseurs[G.id];
  for (const starter of ['mechelot', 'gouttelin', 'bourgeon']) {
    let w = 0, w2 = 0; const n = 200;
    const boss = () => A.equipe.map(([sp, l, t]) => newEcho(D, sp, l, rng, { talent: t, pot: [1, 1, 1, 1, 1, 1] }));
    const meteo = A.meteo;
    const run2 = (mine) => { const st = createBattle({ D, kind: 'trainer', rng, player: { team: mine }, foe: { team: boss(), nom: 'B', ia: 'gardien', objets: A.objets }, zoneLevel: 60, cap: 60, meteo }); st.sides[MOI].ia = 'tactique';
      for (let t = 0; t < 200 && !st.result; t++) { if (st.needSwitch) { forcedSwitch(st, st.sides[MOI].team.findIndex(m => m.hp > 0)); continue; } resolveTurn(st, aiAction(st, MOI)); } return st.result === 'win'; };
    for (let i = 0; i < n; i++) {
      const s0 = newEcho(D, starterAt(starter, G.cap), G.cap, rng);
      if (run2([s0, ...Array.from({ length: G.n }, () => newEcho(D, rng.pick(G.pool), G.cap - 1, rng))])) w++;
      if (run2([newEcho(D, starterAt(starter, G.cap), G.cap, rng), newEcho(D, G.prep, G.cap, rng), ...Array.from({ length: G.n - 1 }, () => newEcho(D, rng.pick(G.pool), G.cap - 1, rng))])) w2++;
    }
    console.log(`${A.nom.padEnd(9)} vs ${D.echos[starterAt(starter, G.cap)].nom.padEnd(9)} + ${G.n} au hasard : ${(w / n * 100).toFixed(0).padStart(3)} % · équipe préparée (${D.echos[G.prep].nom}) : ${(w2 / n * 100).toFixed(0).padStart(3)} %`);
  }
}
