// One-pass verification on the real served build: boots `vite preview`, plays the main scenarios and writes
// screenshots to docs/screenshots. Fails on any console error. Usage: npm run build && npm run verify
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

// Uses a local playwright if installed, else a global one (NODE_PATH=$(npm root -g)).
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = new URL('../docs/screenshots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { stdio: 'pipe', detached: true });
const stopServer = () => { try { process.kill(-server.pid); } catch {} };
server.stderr.on('data', (d) => process.stderr.write(d));
await new Promise((r) => server.stdout.on('data', (d) => String(d).includes('4173') && r()));

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
const shot = async (name) => page.screenshot({ path: `${OUT}${name}.png` });
const key = async (code, ms = 0) => {
  await page.keyboard.down(code);
  if (ms) await page.waitForTimeout(ms);
  await page.keyboard.up(code);
};
const S = () => page.evaluate(() => {
  const m = window.__madinat;
  return { mode: m.player.mode, pos: m.player.pos.toArray().map((v) => Math.round(v)), shipped: m.state.shipped, approvals: m.state.approvals.length, enclaves: m.state.enclaves.map((e) => e.status) };
});

const results = [];
await page.goto('http://localhost:4173/?fresh=1&hour=8');
await page.waitForTimeout(3500);
await shot('00-title-screen');
await page.click('#enter');
results.push(['intro', await page.evaluate(() => document.body.classList.contains('intro') ? 'still open' : 'entered')]);
await page.goto('http://localhost:4173/?fresh=1&nohelp=1&hour=9');
await page.waitForTimeout(2500);
await shot('01-royal-south-gate');

// Walk north towards the gate.
await key('KeyW', 1500);
results.push(['marche', await S()]);

// Supercar on the boulevard.
await page.evaluate(() => window.__madinat.player.pos.set(7, 0, 175));
await key('KeyF');
await key('KeyW', 2500);
results.push(['supercar', await S()]);
await shot('02-supercar');
await key('KeyF');

// eVTOL: climb, fly, jump with the solar parachute.
await page.evaluate(() => window.__madinat.player.pos.set(-14, 0, 174));
await key('KeyF');
await key('Space', 4500);
await key('KeyW', 2500);
results.push(['evtol', await S()]);
await shot('03-evtol-aerial');
await key('KeyF');
await page.waitForTimeout(800);
results.push(['parachute', await S()]);
await shot('04-solar-parachute');

// Fast-forward a working day, then open the command deck.
await key('Digit3');
await page.waitForTimeout(9000);
await key('Digit1');
results.push(['journée x60', await S()]);
await key('Tab');
await page.waitForTimeout(400);
await shot('05-command-deck');
await key('Escape');

// Enter the dome and stand at the Golden Gong; open a pavilion.
await page.evaluate(() => { const p = window.__madinat.player; p.mode = 'foot'; p.chute.visible = false; p.pos.set(0, 1, 80); });
await page.evaluate(() => window.__madinat.player.pos.set(0, 0, -98));
await page.waitForTimeout(600);
await key('KeyE');
await page.waitForTimeout(400);
await shot('06-pavilion-finance');
await key('Escape');

// Souk -> architect -> commission an enclave by clicking a plot.
await page.evaluate(() => window.__madinat.player.pos.set(132, 0, 131));
await page.waitForTimeout(400);
await key('KeyE');
await page.waitForTimeout(300);
await page.click('[data-act="offer"]');
await page.mouse.move(1100, 450);
await page.waitForTimeout(300);
await page.mouse.click(1100, 450);
await page.waitForTimeout(300);
results.push(['architecte', await S()]);

// Liberty Ride: accept, drive to the passenger, then to the destination (vehicle teleported between stops).
await page.goto('http://localhost:4173/?fresh=1&nohelp=1&hour=10');
await page.waitForTimeout(2000);
await key('KeyR');
await page.evaluate(() => window.__madinat.player.pos.set(7, 0, 175));
await key('KeyF');
const hop = async (stop) => {
  await page.evaluate((stop) => {
    const m = window.__madinat;
    const r = m.state.rides.find((x) => x.status === 'to_pickup' || x.status === 'on_board');
    const v = m.player.vehicles.find((x) => x.kind === 'supercar');
    const t = stop === 'pickup' ? r.pickup : r.dropoff;
    v.pos.set(t.x + 3, 0, t.z);
    v.speed = 0;
  }, stop);
  await page.waitForTimeout(900);
};
await hop('pickup');
await shot('08-liberty-ride-pickup');
await hop('dropoff');
results.push(['liberty ride', await page.evaluate(() => window.__madinat.state.liberty)]);
await key('KeyF');

// Forge portals: planetarium, grid (place 3 pieces), dunes.
const enter = async (id) => {
  await page.evaluate((id) => {
    const a = ({ dunes: 172, planetarium: 180, grid: 188 })[id] * Math.PI / 180;
    window.__madinat.player.pos.set(Math.cos(a) * 116.5, 0, -Math.sin(a) * 116.5);
  }, id);
  await page.waitForTimeout(500);
  await key('KeyE');
  await page.waitForTimeout(1500);
};
await enter('planetarium');
await key('KeyW', 1200);
await shot('09-portal-planetarium');
await key('Escape');
await enter('grid');
await key('KeyW', 600);
for (const [i, x] of [[0, 560], [1, 720], [2, 880]]) {
  await key(`Digit${5 + i}`);
  await page.mouse.click(x, 560);
  await page.waitForTimeout(200);
}
await shot('10-portal-architect-grid');
results.push(['grille', await page.evaluate(() => document.getElementById('hint').textContent)]);
await key('Escape');
await enter('dunes');
await key('KeyW', 1500);
await shot('11-portal-solar-dunes');
await key('Escape');
results.push(['retour cité', await S()]);

// Cubefarm LIVE through the same-origin relay (if a demo office runs on 4471): read, then a real merge at the Gong.
const cf = await page.evaluate(() => new Promise((r) => { const w = new WebSocket(`ws://${location.host}/cubefarm/ws`); w.onopen = () => { w.close(); r(true); }; w.onerror = () => r(false); }));
if (cf) {
  await page.goto('http://localhost:4173/?fresh=1&nohelp=1&hour=10&cubefarm=proxy');
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.__madinat.player.pos.set(-98, 0, 2));
  await page.waitForTimeout(500);
  await key('KeyE');
  await page.waitForTimeout(600);
  await shot('12-cubefarm-live-forge');
  await key('Escape');
  // Wait for a PR that QA passed with green CI, go to its pavilion, merge it with two clicks.
  let target = null;
  for (let i = 0; i < 90 && !target; i++) {
    target = await page.evaluate(() => window.__madinat.state.work.find((w) => w.origin === 'cubefarm' && w.status === 'ready') ?? null);
    if (!target) await page.waitForTimeout(1000);
  }
  if (target) {
    await page.evaluate((pav) => {
      const ang = { finance: 90, hr: 45, sales: 0, marketing: 315, support: 270, operations: 225, rd: 180, legal: 135 }[pav] * Math.PI / 180;
      window.__madinat.player.pos.set(Math.cos(ang) * 98, 0, -Math.sin(ang) * 98);
    }, target.pavilion);
    await page.waitForTimeout(500);
    await key('KeyE');
    await page.waitForTimeout(600);
    const btn = `[data-act="cf-merge"][data-id="${target.id}"]`;
    await page.click(btn);
    await page.waitForTimeout(300);
    await shot('13-gong-merge-confirm');
    await page.click(btn);
    await page.waitForTimeout(3000);
  }
  results.push(['cubefarm', await page.evaluate((t) => ({
    live: window.__madinat.state.work.filter((w) => w.origin === 'cubefarm').length,
    agents: (window.__madinat.state.liveAgents ?? []).length,
    mergeTarget: t?.id ?? 'aucune PR prête',
    journal: window.__madinat.state.journal.filter((j) => j.source === 'live' && /Gong|Merge/.test(j.text)).map((j) => j.text),
    nowStatus: t ? window.__madinat.state.work.find((w) => w.id === t.id)?.status : null,
  }), target)]);
  await key('Escape');
} else results.push(['cubefarm', 'non lancé — scénario sauté']);

// Night.
await page.goto('http://localhost:4173/?nohelp=1&hour=22');
await page.waitForTimeout(2500);
await page.evaluate(() => window.__madinat.player.pos.set(0, 0, 84));
await page.waitForTimeout(1500);
await shot('07-madinat-at-night');

const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => (++n, performance.now() - t0 < 2000 ? requestAnimationFrame(f) : r(Math.round(n / 2))); requestAnimationFrame(f); }));
await browser.close();
stopServer();
for (const [k, v] of results) console.log(k.padEnd(12), JSON.stringify(v));
console.log('fps (swiftshader, CPU):', fps);
console.log('console errors:', errors.length ? errors : 'none');
process.exit(errors.length ? 1 : 0);
