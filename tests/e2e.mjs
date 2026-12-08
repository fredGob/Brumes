// Parcours téléphone (Playwright, émulation mobile) : node tests/e2e.mjs [url]
// Nécessite un serveur statique à la racine du projet (ex. : npx http-server -p 8080).
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const URL = process.argv[2] || 'http://localhost:8080/index.html';
const SHOTS = process.env.SHOTS || '/tmp';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', e => errors.push(e.message));
p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
const ok = (c, msg) => { if (!c) { console.log('ÉCHEC :', msg); process.exitCode = 1; } else console.log('ok :', msg); };
const sleep = ms => p.waitForTimeout(ms);
async function clearDialogs(max = 30) {
  for (let i = 0; i < max; i++) {
    const on = await p.evaluate(() => document.getElementById('dlg').classList.contains('on'));
    if (!on) { await sleep(250); if (!(await p.evaluate(() => document.getElementById('dlg').classList.contains('on')))) return; }
    await p.dispatchEvent('#dlg', 'pointerdown'); await sleep(180);
  }
}
// après un combat : apprentissage, évolution et dialogues
async function settle() {
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    const lp = p.locator('#lNo'); if (await lp.count() && await lp.isVisible()) { await lp.click(); continue; }
    const ev = p.locator('.evo .btn.primary'); if (await ev.count() && await ev.isVisible()) { await ev.click(); continue; }
    if (await p.evaluate(() => document.getElementById('dlg').classList.contains('on'))) { await p.dispatchEvent('#dlg', 'pointerdown'); continue; }
    if (await p.evaluate(() => document.getElementById('battle').classList.contains('on') || document.querySelector('.evo') && document.getElementById('ov').classList.contains('on'))) continue;
    return;
  }
}
const heal = (lvl) => p.evaluate(lvl => import('./js/ui/game.js').then(g => { const G = window.__brumes.C.G; for (const m of G.equipe) m.lvl = lvl; g.healAll(); }), lvl);
async function pressA() { await p.dispatchEvent('#bA', 'pointerdown'); await p.dispatchEvent('#bA', 'pointerup'); await sleep(300); }
async function tele(x, y, dir) { await p.evaluate(([x, y, dir]) => { const { W, C } = window.__brumes; W.placePlayer(x, y, dir); C.G.x = x; C.G.y = y; }, [x, y, dir]); await sleep(100); }
// joue un combat en choisissant toujours la première attaque utilisable, ou une action donnée
async function fight(pref = 'move', maxTurns = 40) {
  for (let i = 0; i < 400; i++) {
    const st = await p.evaluate(() => ({ on: document.getElementById('battle').classList.contains('on'), moves: document.querySelectorAll('#bact .mvb:not([disabled])').length, sw: document.querySelectorAll('#bact .swc:not([disabled])').length, sb: [...document.querySelectorAll('#bact .sb')].map(b => b.textContent) }));
    if (!st.on) { await settle(); return; }
    if (st.sw) { await p.locator('#bact .swc:not([disabled])').first().click(); }
    else if (pref === 'capture' && st.sb.some(t => t.startsWith('Lanterne'))) { await p.locator('#bact .sb', { hasText: 'Lanterne' }).click(); await sleep(250); const l = p.locator('#bact .sb', { hasText: 'Lanterne' }); if (await l.count()) await l.first().click(); }
    else if (st.moves) { const sup = p.locator('#bact .mvb:not([disabled]):has(.eff.x2)'); if (await sup.count()) await sup.first().click(); else { const att = p.locator('#bact .mvb:not([disabled])').filter({ hasNotText: 'Statut' }); if (await att.count()) await att.last().click(); else await p.locator('#bact .mvb:not([disabled])').last().click(); } }
    else { await p.dispatchEvent('#battle', 'pointerdown'); }
    await sleep(120);
    // panneaux d'après-combat (apprentissage, évolution)
    const lp = p.locator('#lNo'); if (await lp.count() && await lp.isVisible()) await lp.click();
    const ev = p.locator('.evo .btn.primary'); if (await ev.count() && await ev.isVisible()) await ev.click();
  }
}

await p.goto(URL); await sleep(900);
await p.screenshot({ path: SHOTS + '/e2e-1-titre.png' });
await p.evaluate(async () => { for (const n of [1, 2, 3]) { try { indexedDB.deleteDatabase('brumes'); } catch (e) {} localStorage.clear(); } });
await p.reload(); await sleep(900);
await p.click('[data-slot="1"]'); await sleep(300);
await p.click('.starter[data-k="b"]'); await sleep(500);
await clearDialogs();
ok(await p.evaluate(() => window.__brumes.C.G.quetes.q_ilse === 'active'), 'prologue joué, quête « Trouver Claire » active');

// le passage nord est bloqué sans Écho
await tele(10, 1, 'up');
await p.keyboard.down('ArrowUp'); await sleep(400); await p.keyboard.up('ArrowUp'); await sleep(300);
await clearDialogs();
ok(await p.evaluate(() => window.__brumes.C.G.carte === 'gue'), 'sortie nord fermée tant qu\'on n\'a pas vu Claire');

// Claire : choix du premier Écho
await tele(5, 6, 'up'); await pressA();
for (let i = 0; i < 8; i++) { if (await p.locator('.starter[data-s]').count()) break; await p.dispatchEvent('#dlg', 'pointerdown'); await sleep(200); }
await p.click('.starter[data-s="gouttelin"]'); await sleep(250);
await p.screenshot({ path: SHOTS + '/e2e-2-starter.png' });
await p.click('#stOk'); await sleep(300);
await clearDialogs();
const g1 = await p.evaluate(() => { const G = window.__brumes.C.G; return { n: G.equipe.length, sp: G.equipe[0]?.sp, lant: G.sac.lanterne, flag: G.flags.starter }; });
ok(g1.n === 1 && g1.sp === 'gouttelin' && g1.lant === 5 && g1.flag, 'Gouttelin reçu, 5 Lanternes, drapeau starter');

// route : rencontre sauvage forcée
await p.evaluate(() => window.__brumes.W.enterMap('pres', 11, 26, 'up')); await sleep(500);
await p.screenshot({ path: SHOTS + '/e2e-3-route.png' });
await p.evaluate(() => { const { C, startBattle } = window.__brumes; import('./js/engine/creature.js').then(({ newEcho }) => startBattle({ kind: 'wild', foe: [newEcho(C.D, 'pailleron', 3, C.rng)], ambiance: 'prairie' })); });
await sleep(1500);
await p.screenshot({ path: SHOTS + '/e2e-4-combat.png' });
await fight();
const xp = await p.evaluate(() => { const m = window.__brumes.C.G.equipe[0]; return m.xp + m.lvl * 1000; });
ok(xp > 5000, 'XP gagnée après un combat sauvage');

// capture d'un Écho affaibli
await p.evaluate(() => { const { C, startBattle } = window.__brumes; import('./js/engine/creature.js').then(({ newEcho }) => { const m = newEcho(C.D, 'piaflin', 3, C.rng); m.hp = 1; startBattle({ kind: 'wild', foe: [m], ambiance: 'prairie' }); }); });
await sleep(1500);
for (let t = 0; t < 6; t++) { await fight('capture'); if ((await p.evaluate(() => window.__brumes.C.G.equipe.length)) > 1) break; await p.evaluate(() => { const { C, startBattle } = window.__brumes; return import('./js/engine/creature.js').then(({ newEcho }) => { const m = newEcho(C.D, 'piaflin', 3, C.rng); m.hp = 1; startBattle({ kind: 'wild', foe: [m] }); }); }); await sleep(1500); }
ok(await p.evaluate(() => window.__brumes.C.G.equipe.length === 2 && !!window.__brumes.C.G.pris.piaflin), 'Piaflin capturé et ajouté à l\'équipe');

// dresseur qui repère le joueur (Bastien regarde à gauche depuis 12,22)
await heal(12);
await tele(10, 23, 'up');
await p.keyboard.down('ArrowUp'); await sleep(250); await p.keyboard.up('ArrowUp'); await sleep(1200);
await clearDialogs(6);
await sleep(1200);
ok(await p.evaluate(() => document.getElementById('battle').classList.contains('on')), 'Bastien repère le joueur et lance le combat');
await p.screenshot({ path: SHOTS + '/e2e-5-dresseur.png' });
await fight(); await settle();
ok(await p.evaluate(() => !!window.__brumes.C.G.dresseurs.bastien), 'Bastien battu');

// menus
await p.click('#bEquipe'); await sleep(300); await p.screenshot({ path: SHOTS + '/e2e-6-equipe.png' });
await p.locator('#panel .card').first().click(); await sleep(300); await p.screenshot({ path: SHOTS + '/e2e-7-fiche.png' });
await p.evaluate(() => window.__brumes.M.closeAll());
await p.click('#bSac'); await sleep(300); await p.screenshot({ path: SHOTS + '/e2e-8-sac.png' });
await p.click('#mDex'); await sleep(300); await p.screenshot({ path: SHOTS + '/e2e-9-dex.png' });
await p.evaluate(() => window.__brumes.M.closeAll());

// sauvegarde et reprise
const before = await p.evaluate(() => JSON.stringify(window.__brumes.C.G.equipe.map(m => m.sp)));
await p.evaluate(() => import('./js/ui/game.js').then(g => g.persist(true))); await sleep(400);
await p.reload(); await sleep(900);
await p.click('[data-slot="1"]'); await sleep(300); await p.click('#sGo'); await sleep(500);
const after = await p.evaluate(() => JSON.stringify(window.__brumes.C.G.equipe.map(m => m.sp)));
ok(before === after, 'partie reprise à l\'identique après rechargement');

// Gardien : combat scripté puis Sceau
await heal(40);
await p.evaluate(() => window.__brumes.W.enterMap('moulin', 10, 3, 'up')); await sleep(500);
await pressA(); await clearDialogs(6); await sleep(1500);
await p.screenshot({ path: SHOTS + '/e2e-10-gardien.png' });
await fight(); await settle();
ok(await p.evaluate(() => !!window.__brumes.C.G.flags.aubin), 'Gardien Bernard battu');
await tele(10, 2, 'up'); await pressA();
for (let i = 0; i < 6; i++) { if (await p.locator('#panel2 [data-i="0"]').count() && await p.locator('#panel2 [data-i="0"]').isVisible()) break; await p.dispatchEvent('#dlg', 'pointerdown'); await sleep(200); }
await p.click('#panel2 [data-i="0"]'); await sleep(300); await clearDialogs();
ok(await p.evaluate(() => !!window.__brumes.C.G.flags.sceau1), 'premier Sceau brisé');
await p.screenshot({ path: SHOTS + '/e2e-11-sceau.png' });

// retour chez Claire : prime et deuxième Sceau
await p.evaluate(() => window.__brumes.W.enterMap('gue', 5, 6, 'up')); await sleep(500);
await pressA(); await clearDialogs(); await settle();
ok(await p.evaluate(() => { const G = window.__brumes.C.G; return !!G.flags.prime1 && G.rep.halcyon >= 1 && G.quetes.q_sceau2 === 'active'; }), 'prime reçue, quête du deuxième Sceau active');

// ---------------------------------------------------------------- jalon 2
const walk = async (key, n = 1) => { for (let i = 0; i < n; i++) { await p.keyboard.down(key); await sleep(230); await p.keyboard.up(key); await sleep(120); } await sleep(300); await clearDialogs(); };
const carte = () => p.evaluate(() => window.__brumes.C.G.carte);
await tele(20, 6, 'right'); await walk('ArrowRight');
ok(await carte() === 'chemin', 'sortie est de Saint-Rémy vers le Chemin des Carrières');
await tele(28, 6, 'right'); await walk('ArrowRight');
ok(await carte() === 'chemin', 'route du marais fermée avant le deuxième Sceau');
// obstacle : un Écho Roche brise le rocher fendu
await p.evaluate(() => import('./js/engine/creature.js').then(({ newEcho }) => { const { C } = window.__brumes; C.G.equipe.push(newEcho(C.D, 'caillouche', 15, C.rng)); }));
await tele(24, 8, 'down'); await pressA(); await clearDialogs();
ok(await p.evaluate(() => !!window.__brumes.C.G.ouvert?.['chemin:24,9']), 'le rocher fendu est brisé par un Écho Roche');
await tele(24, 10, 'down'); await pressA(); await clearDialogs();
ok(await p.evaluate(() => !!window.__brumes.C.G.sol.sol_niche), 'objet ramassé derrière le rocher');
// Gardienne Hélène et deuxième Sceau
await heal(45);
await p.evaluate(() => window.__brumes.W.enterMap('carriere', 14, 3, 'up')); await sleep(500);
await pressA(); await clearDialogs(6); await sleep(1500);
await p.screenshot({ path: SHOTS + '/e2e-13-helene.png' });
await fight(); await settle();
ok(await p.evaluate(() => !!window.__brumes.C.G.flags.helene), 'Gardienne Hélène battue');
await tele(13, 1, 'right'); await pressA();
for (let i = 0; i < 8; i++) { if (await p.locator('#panel2 [data-i="0"]').count() && await p.locator('#panel2 [data-i="0"]').isVisible()) break; await p.dispatchEvent('#dlg', 'pointerdown'); await sleep(200); }
await p.click('#panel2 [data-i="0"]'); await sleep(300); await clearDialogs();
ok(await p.evaluate(() => { const G = window.__brumes.C.G; return !!G.flags.sceau2 && G.quetes.q_sceau3 === 'active'; }), 'deuxième Sceau brisé, quête de l\'abbaye active');
await p.evaluate(() => window.__brumes.W.enterMap('chemin', 28, 6, 'right')); await sleep(400);
await walk('ArrowRight');
ok(await carte() === 'marais', 'route du marais ouverte');
await p.screenshot({ path: SHOTS + '/e2e-14-marais.png' });
// nage : le Gouttelin (Marée) permet d'entrer dans l'eau
await heal(45); await tele(7, 5, 'up'); await walk('ArrowUp');
ok(await p.evaluate(() => window.__brumes.C.G.y <= 4 && window.__brumes.C.G.carte === 'marais'), 'un Écho Marée permet de nager');
// Vaucelles : halte et voyage rapide
await p.evaluate(() => window.__brumes.W.enterMap('vaucelles', 16, 9, 'up')); await sleep(500);
await pressA();
for (let i = 0; i < 40; i++) { const r = p.locator('#panel2 .btn', { hasText: 'Repartir' }); if (await r.count() && await r.isVisible()) { await p.screenshot({ path: SHOTS + '/e2e-15-halte.png' }); await r.click(); break; } await p.dispatchEvent('#dlg', 'pointerdown'); await sleep(200); }
await clearDialogs();
ok(await p.evaluate(() => !window.__brumes.C.busy && Object.keys(window.__brumes.C.G.haltes || {}).includes('vaucelles')), 'halte de Vaucelles activée');
await p.evaluate(() => window.__brumes.W.enterMap('foret', 18, 2, 'up')); await sleep(600);
await p.screenshot({ path: SHOTS + '/e2e-16-foret.png' });
// Gardienne Mathilde, troisième Sceau, fin de l'acte 1
await heal(50);
await p.evaluate(() => window.__brumes.W.enterMap('abbaye', 14, 3, 'up')); await sleep(500);
await pressA(); await clearDialogs(6); await sleep(1500);
await p.screenshot({ path: SHOTS + '/e2e-17-mathilde.png' });
await fight(); await settle();
ok(await p.evaluate(() => !!window.__brumes.C.G.flags.mathilde), 'Gardienne Mathilde battue');
await tele(13, 1, 'right'); await pressA();
for (let i = 0; i < 8; i++) { if (await p.locator('#panel2 [data-i="0"]').count() && await p.locator('#panel2 [data-i="0"]').isVisible()) break; await p.dispatchEvent('#dlg', 'pointerdown'); await sleep(200); }
await p.click('#panel2 [data-i="0"]'); await sleep(300);
for (let i = 0; i < 20; i++) { const b = p.locator('#panel .btn.primary', { hasText: 'Continuer' }); if (await b.count() && await b.isVisible()) { await p.screenshot({ path: SHOTS + '/e2e-18-fin.png' }); await b.click(); break; } await p.dispatchEvent('#dlg', 'pointerdown'); await sleep(200); }
await settle();
ok(await p.evaluate(() => !!window.__brumes.C.G.flags.sceau3), 'troisième Sceau brisé, fin de l\'acte 1');

ok(errors.length === 0, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
await b.close();
