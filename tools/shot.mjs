// Capture d'écran d'une page locale : node tools/shot.mjs URL sortie.png [largeur] [hauteur]
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const [url, out, w = '1000', h = '900'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', m => { if (m.type() === 'error') console.log('console:', m.text()); });
p.on('pageerror', e => console.log('pageerror:', e.message));
await p.goto(url); await p.waitForTimeout(800);
await p.screenshot({ path: out, fullPage: true }); await b.close();
