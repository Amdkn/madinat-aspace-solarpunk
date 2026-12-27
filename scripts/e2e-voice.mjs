// e2e:voice — proves proximity voice between two visitors, through the real gateway and the real presence module.
// Builds a small harness page into dist/, starts the gateway on a free port with a throwaway home, opens two
// Chromium pages with a fake microphone, and checks three orders: A first, C first, both at once. Each must end
// with both peers `connected` and each side receiving the other's audio track. Exit code 0 = proven.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { build } = require('esbuild');

const DIST = path.join(ROOT, 'dist');
if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('dist/ manquant : lance npm run build');
  process.exit(2);
}
const harnessJs = path.join(DIST, 'voice-test.js');
const harnessHtml = path.join(DIST, 'voice-test.html');
await build({ entryPoints: [path.join(ROOT, 'scripts/voice/harness.ts')], bundle: true, format: 'esm', outfile: harnessJs, logLevel: 'error' });
fs.writeFileSync(harnessHtml, '<!doctype html><meta charset="utf-8"><title>voice e2e</title><script type="module" src="/voice-test.js"></script>');

const port = await new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => resolve(p));
  });
});
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'madinat-voice-'));
const gw = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', 'gateway/server.mjs'], {
  cwd: ROOT,
  env: { ...process.env, MADINAT_PORT: String(port), MADINAT_HOME: home, MADINAT_PASSWORD: '', CUBEFARM_URL: '', AGENT_OFFICE_URL: '' },
  stdio: 'ignore',
});
const base = `http://127.0.0.1:${port}`;
for (let i = 0; i < 50; i++) {
  // node:http, not fetch: fetch may follow HTTP(S)_PROXY even for 127.0.0.1.
  const up = await new Promise((resolve) => {
    const req = http.get(`${base}/api/config`, (res) => resolve(res.statusCode === 200));
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => req.destroy());
  });
  if (up) break;
  await new Promise((r) => setTimeout(r, 200));
}

const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
let failures = 0;
try {
  for (const [label, gap] of [['A d’abord', 2000], ['C d’abord', -2000], ['ensemble', 0]]) {
    const ctx = await browser.newContext({ permissions: ['microphone'] });
    const open = async (n) => {
      const p = await ctx.newPage();
      await p.goto(`${base}/voice-test.html?name=${n}`);
      await p.waitForFunction(() => window.__v?.state().you, null, { timeout: 15000 });
      return p;
    };
    const a = await open('A');
    const c = await open('C');
    await a.waitForTimeout(500);
    const [first, second] = gap < 0 ? [c, a] : [a, c];
    if (gap === 0) await Promise.all([a.evaluate(() => window.__v.setVoice(true)), c.evaluate(() => window.__v.setVoice(true))]);
    else {
      await first.evaluate(() => window.__v.setVoice(true));
      await first.waitForTimeout(Math.abs(gap));
      await second.evaluate(() => window.__v.setVoice(true));
    }
    const proven = async (p) =>
      p.waitForFunction(
        () => {
          const v = window.__madinatVoice();
          const st = window.__v.state();
          return Object.values(v.peers).some((x) => x.conn === 'connected') && Object.values(st.speaking).some(Boolean);
        },
        null,
        { timeout: 20000 },
      ).then(() => true, () => false);
    const [okA, okC] = await Promise.all([proven(a), proven(c)]);
    const ok = okA && okC;
    if (!ok) {
      failures += 1;
      for (const [n, p] of [['A', a], ['C', c]]) console.error(`  ${n}`, JSON.stringify(await p.evaluate(() => window.__madinatVoice())));
    }
    console.log(`${ok ? '✓' : '✗'} voix ${label} : A ${okA ? 'connecté et entend C' : 'KO'} · C ${okC ? 'connecté et entend A' : 'KO'}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  gw.kill();
  fs.rmSync(harnessJs, { force: true });
  fs.rmSync(harnessHtml, { force: true });
  fs.rmSync(home, { recursive: true, force: true });
}
console.log(failures ? `ÉCHEC : ${failures} scénario(s) sur 3` : 'OK : voix prouvée entre deux visiteurs dans les 3 ordres');
process.exit(failures ? 1 : 0);
