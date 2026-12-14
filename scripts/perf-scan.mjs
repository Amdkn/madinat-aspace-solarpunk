// Where do the draw calls come from? Counts meshes by kind and by top component, on the served build with ?perf.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const server = spawn('npx', ['vite', 'preview', '--port', '4180', '--strictPort'], { stdio: 'pipe', detached: true });
await new Promise((r) => server.stdout.on('data', (d) => String(d).includes('4180') && r()));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://localhost:4180/?perf' + (process.env.Q ?? ''));
await page.waitForTimeout(30000);
const out = await page.evaluate(() => {
  const s = window.__scene;
  if (!s) return 'no scene';
  const by = {};
  let meshes = 0, visible = 0, cast = 0, inst = 0, skinned = 0, transparent = 0;
  const mats = new Set(), geos = new Set(), sigs = new Set();
  const top = (o) => { let p = o; while (p.parent && p.parent !== s) p = p.parent; return p; };
  s.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    let v = true; for (let p = o; p; p = p.parent) if (!p.visible) { v = false; break; }
    if (!v) return;
    visible++;
    if (o.castShadow) cast++;
    if (o.isInstancedMesh) inst++;
    if (o.isSkinnedMesh) skinned++;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m?.transparent) transparent++;
    mats.add(m?.uuid); geos.add(o.geometry?.uuid);
    const chain = []; for (let p = o.parent; p && p !== s; p = p.parent) chain.unshift(p.name || p.type);
    const key = chain.slice(1, 3).join(' > ') || '(root)';
    by[key] = (by[key] || 0) + 1;
    const sig = m ? [m.type, m.color?.getHexString(), m.emissive?.getHexString(), m.roughness, m.metalness, m.opacity, m.transparent, m.side, m.map?.uuid, m.emissiveIntensity, m.vertexColors, m.wireframe].join('|') : 'none';
    sigs.add(sig);
  });
  const lights = []; s.traverse((o) => o.isLight && lights.push(o.type + (o.castShadow ? '+shadow' : '')));
  return { meshes, visible, cast, inst, skinned, transparent, materials: mats.size, materialSignatures: sigs.size, geometries: geos.size, lights, perf: window.__perf, topGroups: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 25) };
});
console.log(JSON.stringify({ perf: out.perf, opt: await page.evaluate(() => window.__opt ?? null), why: await page.evaluate(() => window.__optWhy ?? null), cull: await page.evaluate(() => window.__cull ?? null), visible: out.visible, cast: out.cast }));
await browser.close();
try { process.kill(-server.pid); } catch {}
