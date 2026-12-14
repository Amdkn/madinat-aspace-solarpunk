// Frame budget on fixed views: draw calls and triangles (GPU-independent), plus fps of THIS machine.
// npm run build && npm run perf   (fps in a container without GPU is software rendering, not a laptop figure)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const server = spawn('npx', ['vite', 'preview', '--port', '4179', '--strictPort'], { stdio: 'pipe', detached: true });
await new Promise((r) => server.stdout.on('data', (d) => String(d).includes('4179') && r()));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://localhost:4179/?perf');
await page.waitForTimeout(8000);
console.log(JSON.stringify(await page.evaluate(() => window.__perf ?? null)));
await browser.close();
try { process.kill(-server.pid); } catch {}
