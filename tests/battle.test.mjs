// Tests du moteur de combat : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeRng } from '../js/engine/rng.js';
import { newEcho, calcStats, maxHp, gainXp, xpNeed, typeEff, evolutionReady, evolve } from '../js/engine/creature.js';
import { createBattle, resolveTurn, forcedSwitch, computeDamage, aiAction, captureChance, MOI, ADV, active } from '../js/engine/battle.js';

const D = JSON.parse(readFileSync(new URL('../data/jeu.json', import.meta.url)));
const fixed = (sp, lvl, extra = {}) => newEcho(D, sp, lvl, makeRng(1), { nature: 'hardi', pot: [0, 0, 0, 0, 0, 0], irise: false, ...extra });
function battle(me, foe, opts = {}) {
  return createBattle({ D, kind: opts.kind || 'trainer', seed: opts.seed ?? 42, player: { team: me }, foe: { team: foe, nom: 'Test', ia: opts.ia || 'tactique', objets: opts.objets }, zoneLevel: opts.zoneLevel || 10, cap: opts.cap || 60 });
}

test('table des types conforme à la spec', () => {
  assert.equal(typeEff(D, 'braise', ['seve']), 2);
  assert.equal(typeEff(D, 'braise', ['maree']), 0.5);
  assert.equal(typeEff(D, 'orage', ['roche']), 0);
  assert.equal(typeEff(D, 'ombre', ['brume']), 0);
  assert.equal(typeEff(D, 'brume', ['ombre']), 0);
  assert.equal(typeEff(D, 'roche', ['braise', 'orage']), 4, 'double type : ×4 possible');
  assert.equal(typeEff(D, 'maree', ['seve', 'roche']), 1);
});

test('statistiques : tempérament et potentiel', () => {
  const a = fixed('mechelot', 20, { nature: 'hardi' });
  const b = fixed('mechelot', 20, { nature: 'assure' });
  assert.ok(calcStats(D, a).atk > calcStats(D, b).atk, 'Hardi : +Attaque');
  assert.ok(calcStats(D, a).def < calcStats(D, b).def, 'Hardi : −Défense');
  const c = fixed('mechelot', 20, { pot: [3, 3, 3, 3, 3, 3] });
  assert.ok(calcStats(D, c).spe > calcStats(D, a).spe * 1.1, '3 étoiles : +15 %');
});

test('dégâts : formule de la spec (STAB, efficacité, aléa 0,85–1)', () => {
  const st = battle([fixed('mechelot', 10)], [fixed('bourgeon', 10)]);
  const mv = D.attaques.flammeche;
  const r = computeDamage(st, MOI, ADV, mv, { noRandom: true, alpha: 1 });
  const A = calcStats(D, active(st, MOI)).spa, R = calcStats(D, active(st, ADV)).res;
  const base = Math.floor(Math.floor(Math.floor(2 * 10 / 5 + 2) * 40 * A / R) / 50) + 2;
  assert.equal(r.eff, 2);
  assert.equal(r.dmg, Math.floor(base * 1.5 * 2));
});

test('combat rejoué à l\'identique avec la même graine', () => {
  const run = seed => {
    const st = battle([fixed('mechelot', 12), fixed('gouttelin', 12)], [fixed('bourbelle', 12), fixed('piaflin', 12)], { seed });
    const log = [];
    for (let i = 0; i < 40 && !st.result; i++) {
      if (st.needSwitch) { log.push(...forcedSwitch(st, st.sides[MOI].team.findIndex(m => m.hp > 0)).map(e => e.txt)); continue; }
      log.push(...resolveTurn(st, aiAction(st, MOI)).map(e => e.txt));
    }
    return log.join('|');
  };
  // le camp joueur utilise aussi l'IA : on lui donne un mode
  assert.equal(run(7), run(7));
  assert.notEqual(run(7), run(8));
});

test('priorité : Vive-attaque passe avant un Écho plus rapide', () => {
  const lent = fixed('pailleron', 10, { moves: ['vive'] });
  const rapide = fixed('etincelot', 30, { moves: ['charge'] });
  const st = battle([lent], [rapide]);
  const ev = resolveTurn(st, { type: 'move', move: 0 }, { type: 'move', move: 0 });
  const first = ev.find(e => e.t === 'attaque');
  assert.equal(first.side, MOI);
});

test('statuts : brûlure (1/16, Attaque ÷2), immunité de type, poison grave croissant', () => {
  const st = battle([fixed('bourgeon', 20, { moves: ['charge'] })], [fixed('mechelot', 20, { moves: ['feufollet'] })], { seed: 3 });
  // Feu follet : 85 % de précision, on rejoue jusqu'au statut
  for (let i = 0; i < 6 && !active(st, MOI).status; i++) resolveTurn(st, { type: 'move', move: 0 }, { type: 'move', move: 0 });
  assert.equal(active(st, MOI).status.k, 'brn');
  // un Braise ne peut pas être brûlé
  const st2 = battle([fixed('mechelot', 20, { moves: ['charge'] })], [fixed('mechelot', 20, { moves: ['feufollet'] })]);
  const ev = resolveTurn(st2, { type: 'move', move: 0 }, { type: 'move', move: 0 });
  assert.equal(active(st2, MOI).status, null);
  assert.ok(ev.some(e => e.txt === 'Ça n\'a aucun effet.') || ev.some(e => e.t === 'rate'));
  // poison grave
  const me = fixed('caillouche', 30, { moves: ['durcissement'] });
  const st3 = battle([me], [fixed('fielotte', 30, { moves: ['toxine'] })], { seed: 11 });
  for (let i = 0; i < 6 && !me.status; i++) resolveTurn(st3, { type: 'move', move: 0 }, { type: 'move', move: 0 });
  // Caillouche est Roche : le poison le touche ; vérifier la progression des dégâts
  const hp0 = me.hp; resolveTurn(st3, { type: 'move', move: 0 }, { type: 'move', move: 0 });
  const d1 = hp0 - me.hp; const hp1 = me.hp; resolveTurn(st3, { type: 'move', move: 0 }, { type: 'move', move: 0 });
  assert.ok(hp1 - me.hp > d1, 'le poison grave augmente chaque tour');
});

test('crans de statistiques plafonnés à ±6 et remis à zéro au changement', () => {
  const st = battle([fixed('bourgeon', 20, { moves: ['croissance'] }), fixed('gouttelin', 20)], [fixed('caillouche', 20, { moves: ['durcissement'] })]);
  for (let i = 0; i < 8; i++) resolveTurn(st, { type: 'move', move: 0 }, { type: 'move', move: 0 });
  assert.equal(st.sides[MOI].v.stages.atk, 6);
  resolveTurn(st, { type: 'switch', to: 1 }, { type: 'move', move: 0 });
  assert.equal(st.sides[MOI].v.stages.atk, 0);
});

test('XP pour les seuls Échos qui ont combattu, malus au-delà du niveau de zone', () => {
  const a = fixed('mechelot', 10, { moves: ['tison'] }), b = fixed('gouttelin', 10), c = fixed('bourgeon', 10);
  const st = battle([a, b, c], [fixed('pailleron', 3)], { kind: 'wild', zoneLevel: 4 });
  // b participe brièvement
  resolveTurn(st, { type: 'switch', to: 1 }, { type: 'move', move: 0 });
  resolveTurn(st, { type: 'switch', to: 0 }, { type: 'move', move: 0 });
  let n = 0; while (!st.result && n++ < 10) resolveTurn(st, { type: 'move', move: 0 }, { type: 'move', move: 0 });
  assert.equal(st.result, 'win');
  assert.ok(a.xp > 0 || a.lvl > 10);
  assert.ok(b.xp > 0 || b.lvl > 10);
  assert.equal(c.xp, 0, 'resté en réserve : aucune XP');
});

test('plafond de niveau : l\'XP au-delà est perdue', () => {
  const m = fixed('pailleron', 13);
  const ev = gainXp(D, m, 99999, 13);
  assert.equal(m.lvl, 13); assert.equal(ev.length, 0);
  const m2 = fixed('pailleron', 5);
  gainXp(D, m2, 99999, 13);
  assert.equal(m2.lvl, 13); assert.equal(m2.xp, 0);
  assert.ok(xpNeed(10) > xpNeed(5));
});

test('apprentissage et évolution par niveau', () => {
  const m = fixed('pailleron', 11);
  const ev = gainXp(D, m, xpNeed(11));
  assert.equal(m.lvl, 12);
  assert.ok(ev.some(e => e.t === 'apprend' || e.t === 'propose'));
  assert.equal(evolutionReady(D, m), 'meulard');
  evolve(D, m, 'meulard');
  assert.equal(m.sp, 'meulard');
  assert.ok(D.echos.meulard.talents.includes(m.talent));
});

test('capture : plus facile quand l\'Écho est affaibli ou endormi', () => {
  const st = battle([fixed('mechelot', 10)], [fixed('gouttelin', 8)], { kind: 'wild' });
  const full = captureChance(st, 'lanterne');
  active(st, ADV).hp = 1;
  const low = captureChance(st, 'lanterne');
  active(st, ADV).status = { k: 'slp', n: 2 };
  const sleep = captureChance(st, 'lanterne');
  assert.ok(full < low && low < sleep);
  assert.ok(captureChance(st, 'lanterne_aube') >= sleep);
});

test('IA tactique : choisit l\'attaque très efficace', () => {
  const foe = fixed('etincelot', 15, { moves: ['charge', 'etincelle'] });
  const st = battle([fixed('gouttelin', 15)], [foe]);
  let n = 0;
  for (let i = 0; i < 30; i++) { if (aiAction(st, ADV).move === 1) n++; }
  assert.ok(n >= 27, `Étincelle choisie ${n}/30`);
});

test('IA gardien : se soigne une fois sous 30 % des PV', () => {
  const foe = fixed('ressac', 13);
  const st = battle([fixed('etincelot', 13)], [foe], { ia: 'gardien', objets: ['grand_baume'] });
  foe.hp = 5;
  let used = false;
  for (let i = 0; i < 10 && !used; i++) used = aiAction(st, ADV).type === 'item';
  assert.ok(used);
  const ev = resolveTurn(st, { type: 'move', move: 0 }, { type: 'item', item: 'grand_baume', target: 0 });
  assert.ok(ev.some(e => e.t === 'soin'));
  assert.equal(st.sides[ADV].objets.length, 0);
});

test('K.O. du joueur : remplacement demandé puis combat qui reprend', () => {
  const faible = fixed('pailleron', 3); faible.hp = 1;
  const st = battle([faible, fixed('mechelot', 20)], [fixed('caillouche', 15, { moves: ['jetpierre'] })], { seed: 5 });
  let guard = 0;
  while (!st.needSwitch && !st.result && guard++ < 10) resolveTurn(st, { type: 'move', move: 0 });
  assert.ok(st.needSwitch);
  const ev = forcedSwitch(st, 1);
  assert.ok(ev.some(e => e.t === 'envoi' && e.side === MOI));
  resolveTurn(st, { type: 'move', move: 0 });
});

test('fuite impossible contre un dresseur', () => {
  const st = battle([fixed('mechelot', 10)], [fixed('pailleron', 10)]);
  const ev = resolveTurn(st, { type: 'run' });
  assert.equal(st.result === 'run', false);
  assert.ok(ev.some(e => /Impossible de fuir/.test(e.txt || '')));
});
