// Madinat's sovereign gateway: one Node process that serves the built city (dist/), proxies a Cubefarm office
// (REST + /ws + /ws/term under /cf) and an Agent Office (under /ao), and adds what Madinat owns itself:
// sign-in, R10 receipts on aspace.tape, Beth's quiet hours, Jerry's kill-switches, the 12WY scorecard, presence
// and the shared whiteboard. Run: node --experimental-strip-types gateway/server.mjs (npm run gateway).
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import { readV6Projection } from './v6Workgraph.mjs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { AgentOfficeMirror } from './agentOffice.mjs';
import { CubefarmMirror } from './mirror.mjs';
import { classifyCommand, cycleWeek, isQuietHour, jerryHolds, JERRY_GAUGES, scorecard } from './rules.mjs';
import { sha256, Tape } from './tape.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const PORT = Number(env.MADINAT_PORT ?? 4480);
const HOST = env.MADINAT_HOST ?? '127.0.0.1';
const HOME = path.resolve(env.MADINAT_HOME ?? path.join(ROOT, '.madinat-home'));
const DIST = path.join(ROOT, 'dist');
const CUBEFARM = env.CUBEFARM_URL ? new URL(env.CUBEFARM_URL) : null;
const AGENT_OFFICE = env.AGENT_OFFICE_URL ? new URL(env.AGENT_OFFICE_URL) : null;
const PASSWORD = env.MADINAT_PASSWORD ?? '';
if (PASSWORD === 'change-me') {
  console.error('MADINAT_PASSWORD vaut encore « change-me » : choisis un vrai mot de passe (.env).');
  process.exit(1);
}
const AO_PASSWORD = env.AGENT_OFFICE_PASSWORD ?? '';
const TZ = env.MADINAT_TZ ?? 'Europe/Paris';
const QUIET = (env.BETH_HOURS ?? '0-5').split('-').map(Number);
const BETH_FORCE = env.BETH_FORCE ?? ''; // 'on' | 'off' for tests; '' = the clock decides
fs.mkdirSync(HOME, { recursive: true });

const tape = new Tape(path.join(HOME, 'aspace.tape.jsonl'));
const statePath = path.join(HOME, 'gateway-state.json');
const state = Object.assign(
  { harmony: { sante: 7, social: 7, joie: 7, cash: 7 }, whiteboard: [], bethPaused: [], interests: 0 },
  fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : {},
);
const saveState = () => {
  fs.writeFileSync(`${statePath}.tmp`, JSON.stringify(state, null, 2));
  fs.renameSync(`${statePath}.tmp`, statePath);
};
const readJson = (file, fallback) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback);
const plan = () => readJson(path.join(ROOT, 'gateway', 'plan.json'), { tactics: [] });
const portfolio = () => readJson(path.join(HOME, 'portfolio.json'), readJson(path.join(ROOT, 'gateway', 'portfolio.json'), { companies: [] }));

const aoMirror = AGENT_OFFICE && AO_PASSWORD ? new AgentOfficeMirror(AGENT_OFFICE.href, AO_PASSWORD) : null;
const ORCHESTRATOR = CUBEFARM ? 'cubefarm' : aoMirror ? 'agentOffice' : 'simulated';
const mirror = CUBEFARM ? new CubefarmMirror(`${CUBEFARM.protocol === 'https:' ? 'wss' : 'ws'}://${CUBEFARM.host}/ws`, path.join(HOME, 'events.jsonl')) : null;
// F-60: what the agents change on their own (merge, QA verdict, hire) gets an R10 receipt too, not only commands.
const AGENT_RECEIPTS = new Set(['merge', 'qa-passed', 'qa-failed', 'hire']);
if (mirror)
  mirror.onFact = (f) => {
    if (!AGENT_RECEIPTS.has(f.kind)) return;
    tape.append({ actor: f.agent ? `agent:${f.agent}` : 'agent', action: f.kind, target: f.pr ? `${f.repo}#${f.pr}` : (f.repo ?? null), source: 'cubefarm', result: { status: 200, ok: true }, proof: sha256(JSON.stringify(f)) });
  };

// ---------- auth ----------
const SECRET = (() => {
  const f = path.join(HOME, 'session.key');
  if (!fs.existsSync(f)) fs.writeFileSync(f, randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
})();
const sign = (v) => `${v}.${createHmac('sha256', SECRET).update(v).digest('base64url')}`;
function sessionOf(req) {
  const m = /(?:^|;\s*)madinat_sid=([^;]+)/.exec(req.headers.cookie ?? '');
  if (!m) return null;
  const raw = decodeURIComponent(m[1]);
  const dot = raw.lastIndexOf('.');
  const v = raw.slice(0, dot);
  const expected = sign(v);
  if (expected.length !== raw.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(raw))) return null;
  const [name, exp] = v.split('|');
  return Number(exp) > Date.now() ? { name: Buffer.from(name, 'base64url').toString() } : null;
}
const authed = (req) => !PASSWORD || !!sessionOf(req);
// Without a password only loopback names are served (DNS rebinding); MADINAT_HOSTS adds your own names.
const ALLOWED_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', ...String(env.MADINAT_HOSTS ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean)]);
const hostOk = (req) => !!PASSWORD || ALLOWED_HOSTS.has(String(req.headers.host ?? '').replace(/:\d+$/, '').toLowerCase());
/** CSRF: a browser always sends Origin on cross-site writes and websockets; it must be this very host. */
const sameOrigin = (req) => {
  const o = req.headers.origin;
  if (o === undefined) return true; // curl, scripts, same-origin GET
  try {
    return new URL(o).host === req.headers.host;
  } catch {
    return false;
  }
};
const loginTries = new Map();
const interestHits = new Map();
const actorOf = (req) => sessionOf(req)?.name ?? 'founder';

// ---------- helpers ----------
function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'content-type': typeof body === 'object' && !Buffer.isBuffer(body) ? 'application/json' : 'text/plain; charset=utf-8', ...headers });
  res.end(data);
}
function readBody(req, limit = 1 << 20) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let n = 0;
    req.on('data', (c) => {
      n += c.length;
      if (n > limit) reject(new Error('body too large'));
      else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const parseJson = (buf) => {
  try {
    return buf.length ? JSON.parse(String(buf)) : {};
  } catch {
    return null;
  }
};

function bethQuiet(now = new Date()) {
  if (BETH_FORCE === 'on') return true;
  if (BETH_FORCE === 'off') return false;
  return isQuietHour(now, TZ, QUIET);
}

/** Why new dispatch is held right now, or null. */
function holdReason() {
  if (bethQuiet()) return `Beth : aucun nouveau dispatch entre ${QUIET[0]} h et ${QUIET[1]} h (${TZ})`;
  const low = jerryHolds(state.harmony);
  if (low.length) return `Jerry : jauge${low.length > 1 ? 's' : ''} ${low.join(', ')} sous le seuil, le fondateur passe avant le travail`;
  return null;
}

// ---------- proxy ----------
function proxyHttp(req, res, target, pathname, search, body, onDone) {
  const headers = { ...req.headers, host: target.host };
  delete headers.cookie;
  delete headers['content-length'];
  if (body) headers['content-length'] = String(body.length);
  const up = http.request({ host: target.hostname, port: target.port || 80, method: req.method, path: pathname + search, headers }, (r) => {
    const chunks = [];
    r.on('data', (c) => chunks.push(c));
    r.on('end', () => {
      const buf = Buffer.concat(chunks);
      const h = { ...r.headers };
      delete h['content-length'];
      res.writeHead(r.statusCode ?? 502, h);
      res.end(buf);
      onDone?.(r.statusCode ?? 502, buf);
    });
  });
  up.on('error', (e) => {
    send(res, 502, { error: `orchestrateur injoignable : ${e.message}` });
    onDone?.(502, Buffer.from(''));
  });
  if (body) up.end(body);
  else up.end();
}

/** Raw upgrade relay: the browser's websocket goes straight through to the orchestrator. */
function proxyUpgrade(req, socket, head, target, pathname) {
  const up = net.connect(Number(target.port || 80), target.hostname, () => {
    const lines = [`${req.method} ${pathname} HTTP/1.1`];
    for (const [k, v] of Object.entries(req.headers)) {
      if (k === 'cookie') continue;
      lines.push(`${k}: ${k === 'host' ? target.host : v}`);
    }
    up.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (head?.length) up.write(head);
    socket.pipe(up).pipe(socket);
  });
  const close = () => {
    socket.destroy();
    up.destroy();
  };
  up.on('error', close);
  socket.on('error', close);
}

async function handleCommand(req, res, target, sub, search, source) {
  const cmd = classifyCommand(req.method, sub);
  const body = req.method === 'GET' || req.method === 'HEAD' ? null : await readBody(req);
  if (!cmd) return proxyHttp(req, res, target, sub, search, body);
  const idem = req.headers['x-madinat-idem'] ? String(req.headers['x-madinat-idem']).slice(0, 120) : null;
  if (tape.seen(idem)) return send(res, 409, { error: 'déjà fait : ce reçu existe (rejeu ignoré)', idem });
  const request = { method: req.method, path: sub, bodySha256: body ? sha256(body) : null };
  const reason = cmd.dispatch ? holdReason() : null;
  if (reason) {
    const receipt = tape.append({ actor: actorOf(req), action: cmd.action, target: cmd.target, source, request, idem, result: { status: 423, held: true, reason } });
    return send(res, 423, { error: reason, receipt: receipt.hash });
  }
  proxyHttp(req, res, target, sub, search, body, (status, buf) => {
    const reply = parseJson(buf);
    tape.append({
      actor: actorOf(req),
      action: cmd.action,
      target: cmd.target,
      source,
      request,
      idem,
      result: { status, ok: status < 400, error: status >= 400 ? (reply?.error ?? null) : null },
      proof: status < 400 ? sha256(buf) : null,
    });
  });
}

// ---------- static ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.webm': 'video/webm', '.mp4': 'video/mp4', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
function serveStatic(res, pathname) {
  let file = path.join(DIST, path.normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  if (!fs.existsSync(file)) return send(res, 503, 'dist/ manquant : lance npm run build');
  const ext = path.extname(file);
  res.writeHead(200, { 'content-type': MIME[ext] ?? 'application/octet-stream', 'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=3600' });
  fs.createReadStream(file).pipe(res);
}

// ---------- routes ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const p = url.pathname;
  if (!hostOk(req)) return send(res, 421, 'hôte inconnu : ajoute-le à MADINAT_HOSTS');
  if (req.method !== 'GET' && req.method !== 'HEAD' && !sameOrigin(req)) return send(res, 403, { error: 'origine refusée' });
  try {
    if (p === '/api/config') {
      return send(res, 200, {
        orchestrator: ORCHESTRATOR,
        agentOffice: !!aoMirror,
        demo: mirror?.state.demo ?? true,
        auth: !!PASSWORD,
        signedIn: authed(req),
        bethQuietHours: QUIET,
        bethQuietNow: bethQuiet(),
        timeZone: TZ,
        features: ['tape', 'beth', 'jerry', 'scorecard', 'presence', 'whiteboard', 'portfolio', 'interest'],
      });
    }
    if (p === '/api/login' && req.method === 'POST') {
      const ip = req.socket.remoteAddress ?? '?';
      const t = loginTries.get(ip) ?? { n: 0, until: 0 };
      if (Date.now() < t.until) return send(res, 429, { error: 'trop d’essais, réessaie dans une minute' });
      const b = parseJson(await readBody(req)) ?? {};
      const given = Buffer.from(String(b.password ?? ''));
      const want = Buffer.from(PASSWORD);
      if (!PASSWORD || given.length !== want.length || !timingSafeEqual(given, want)) {
        t.n += 1;
        if (t.n >= 5) Object.assign(t, { n: 0, until: Date.now() + 60_000 });
        loginTries.set(ip, t);
        return send(res, 401, { error: 'mot de passe incorrect' });
      }
      loginTries.delete(ip);
      const name = String(b.name ?? 'fondateur').slice(0, 40) || 'fondateur';
      const v = `${Buffer.from(name).toString('base64url')}|${Date.now() + 30 * 24 * 3600 * 1000}`;
      return send(res, 200, { ok: true, name }, { 'set-cookie': `madinat_sid=${encodeURIComponent(sign(v))}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });
    }
    if (p === '/api/logout' && req.method === 'POST') return send(res, 200, { ok: true }, { 'set-cookie': 'madinat_sid=; Path=/; Max-Age=0' });
    if (p === '/api/interest' && req.method === 'POST') {
      // P5: a visitor asks for a pavillon. Public on purpose (the landing page); stored, never sent anywhere.
      const b = parseJson(await readBody(req, 16 << 10)) ?? {};
      const entry = { at: new Date().toISOString(), tier: String(b.tier ?? '').slice(0, 20), company: String(b.company ?? '').slice(0, 120), contact: String(b.contact ?? '').slice(0, 160), note: String(b.note ?? '').slice(0, 1000) };
      if (!entry.contact) return send(res, 400, { error: 'contact requis' });
      // Public endpoint: 3 requests a minute per address, a 5 MB file at most. Not an agent action, so no R10 receipt.
      const ip = req.socket.remoteAddress ?? '?';
      const recent = (interestHits.get(ip) ?? []).filter((at) => at > Date.now() - 60_000);
      if (recent.length >= 3) return send(res, 429, { error: 'trop de demandes, réessaie dans une minute' });
      interestHits.set(ip, [...recent, Date.now()]);
      const file = path.join(HOME, 'interests.jsonl');
      if (fs.existsSync(file) && fs.statSync(file).size > 5 << 20) return send(res, 507, { error: 'liste pleine, écris directement au fondateur' });
      fs.appendFileSync(file, `${JSON.stringify(entry)}\n`);
      state.interests += 1;
      saveState();
      return send(res, 200, { ok: true });
    }
    if (p.startsWith('/api/') || p.startsWith('/cf/') || p.startsWith('/ao/')) {
      if (!authed(req)) return send(res, 401, { error: 'connexion requise' });
    }
    if (p === '/api/v6/workgraph') {
      const headers = { 'cache-control': 'private, no-store', 'vary': 'Cookie' };
      if (req.method !== 'GET') return send(res, 405, { error: 'lecture seule' }, { ...headers, allow: 'GET' });
      if (!PASSWORD || !sessionOf(req)) return send(res, 401, { error: 'session protégée requise' }, headers);
      const endpoint = env.V6_WORKGRAPH_URL;
      const credential = env.V6_WORKGRAPH_TOKEN;
      if (!endpoint || !credential) return send(res, 503, { error: 'source V6 non configurée' }, headers);
      try { return send(res, 200, await readV6Projection(endpoint, credential), headers); }
      catch { return send(res, 502, { error: 'source V6 indisponible' }, headers); }
    }
    if (p === '/api/me') return send(res, 200, { name: actorOf(req) });
    if (p === '/api/tape') {
      const limit = Math.min(500, Number(url.searchParams.get('limit') ?? 100));
      return send(res, 200, { head: tape.last?.hash ?? null, count: tape.receipts.length, receipts: tape.receipts.slice(-limit).reverse() });
    }
    if (p === '/api/tape/verify') return send(res, 200, tape.verify());
    if (p === '/api/guards') return send(res, 200, { hold: holdReason(), bethQuiet: bethQuiet(), quietHours: QUIET, timeZone: TZ, harmony: state.harmony, jerryLow: jerryHolds(state.harmony), bethPausedFloors: state.bethPaused });
    if (p === '/api/harmony' && req.method === 'PUT') {
      const b = parseJson(await readBody(req)) ?? {};
      for (const g of JERRY_GAUGES) if (typeof b[g] === 'number') state.harmony[g] = Math.max(0, Math.min(10, Math.round(b[g])));
      saveState();
      tape.append({ actor: actorOf(req), action: 'harmony', target: 'jerry', request: { method: 'PUT', path: p, bodySha256: sha256(JSON.stringify(state.harmony)) }, result: { status: 200, ok: true } });
      return send(res, 200, { harmony: state.harmony, jerryLow: jerryHolds(state.harmony) });
    }
    if (p === '/api/scorecard') {
      const week = Number(url.searchParams.get('week') ?? cycleWeek(new Date()));
      const events = mirror?.events ?? [];
      const weeks = Array.from({ length: 12 }, (_, i) => scorecard(i + 1, tape.receipts, events, plan()));
      return send(res, 200, { current: cycleWeek(new Date()), week: scorecard(week, tape.receipts, events, plan()), weeks });
    }
    if (p === '/api/events') return send(res, 200, { events: (mirror?.events ?? []).slice(-200).reverse() });
    if (p === '/api/portfolio') {
      const snap = mirror?.snapshot() ?? null;
      const companies = portfolio().companies.map((c) => {
        const floors = (snap?.floors ?? []).filter((f) => c.repos.includes(f.repoId));
        const floorNums = new Set(floors.map((f) => f.floor));
        const agents = (snap?.agents ?? []).filter((a) => a.floor != null && floorNums.has(a.floor));
        const merges = (mirror?.events ?? []).filter((e) => e.kind === 'merge' && c.repos.includes(e.repo)).length;
        return {
          ...c,
          live: floors.length > 0,
          floors: floors.map((f) => f.floor),
          openIssues: floors.reduce((a, f) => a + f.openIssues, 0),
          openPulls: floors.reduce((a, f) => a + f.openPulls, 0),
          agents: agents.length,
          working: agents.filter((a) => a.status === 'working').length,
          waiting: agents.filter((a) => a.waiting).length,
          merges,
        };
      });
      return send(res, 200, { demo: snap?.demo ?? true, companies });
    }
    if (p === '/api/whiteboard') {
      if (req.method === 'GET') return send(res, 200, { strokes: state.whiteboard });
      if (req.method === 'DELETE') {
        state.whiteboard = [];
        saveState();
        broadcastPresence({ t: 'board', strokes: [] });
        return send(res, 200, { ok: true });
      }
    }
    if (p === '/api/ao/snapshot') {
      if (!aoMirror) return send(res, 503, { error: 'aucun Agent Office branché (AGENT_OFFICE_URL + AGENT_OFFICE_PASSWORD)' });
      return send(res, 200, { live: aoMirror.live, version: aoMirror.version, snapshot: aoMirror.snapshot() });
    }
    if (p === '/api/ao/command' && req.method === 'POST') {
      if (!aoMirror) return send(res, 503, { error: 'aucun Agent Office branché' });
      const raw = await readBody(req, 64 << 10);
      const b = parseJson(raw) ?? {};
      const idem = req.headers['x-madinat-idem'] ? String(req.headers['x-madinat-idem']).slice(0, 120) : null;
      if (tape.seen(idem)) return send(res, 409, { error: 'déjà fait : ce reçu existe (rejeu ignoré)', idem });
      const request = { method: 'POST', path: p, bodySha256: sha256(raw) };
      const reason = holdReason();
      if (reason) {
        const receipt = tape.append({ actor: actorOf(req), action: `ao-${b.t ?? '?'}`, target: b.workerId ?? null, source: 'agentOffice', request, idem, result: { status: 423, held: true, reason } });
        return send(res, 423, { error: reason, receipt: receipt.hash });
      }
      try {
        const what = aoMirror.command(b);
        // Agent Office has no reply to a command frame: the receipt says it was sent, not that it succeeded.
        tape.append({ actor: actorOf(req), ...what, source: 'agentOffice', request, idem, result: { status: 202, ok: true, sent: true } });
        return send(res, 202, { ok: true, sent: true });
      } catch (e) {
        tape.append({ actor: actorOf(req), action: `ao-${b.t ?? '?'}`, target: b.workerId ?? null, source: 'agentOffice', request, idem, result: { status: 400, ok: false, error: e.message } });
        return send(res, 400, { error: e.message });
      }
    }
    if (p === '/api/presence') return send(res, 200, { visitors: [...visitors.values()].map((v) => v.view) });
    if (p.startsWith('/cf/')) {
      if (!CUBEFARM) return send(res, 503, { error: 'aucun Cubefarm branché (CUBEFARM_URL)' });
      return handleCommand(req, res, CUBEFARM, p.slice(3), url.search, 'cubefarm');
    }
    if (p.startsWith('/preview/')) {
      // Cubefarm's preview gateway keeps its own paths (its service worker is scoped to /preview/).
      if (!CUBEFARM) return send(res, 503, { error: 'aucun Cubefarm branché' });
      if (!authed(req)) return send(res, 401, 'connexion requise');
      const body = req.method === 'GET' || req.method === 'HEAD' ? null : await readBody(req, 32 << 20);
      return proxyHttp(req, res, CUBEFARM, p, url.search, body);
    }
    if (p.startsWith('/ao/')) {
      if (!AGENT_OFFICE) return send(res, 503, { error: 'aucun Agent Office branché (AGENT_OFFICE_URL)' });
      const body = req.method === 'GET' || req.method === 'HEAD' ? null : await readBody(req);
      return proxyHttp(req, res, AGENT_OFFICE, p.slice(3), url.search, body);
    }
    if (p.startsWith('/api/')) return send(res, 404, { error: 'route inconnue' });
    return serveStatic(res, p);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: String(e?.message ?? e) });
  }
});

// ---------- presence, whiteboard, WebRTC signaling (F-41) ----------
const presenceWss = new WebSocketServer({ noServer: true });
const visitors = new Map(); // id -> { ws, view }
function broadcastPresence(msg, except) {
  const data = JSON.stringify(msg);
  for (const [id, v] of visitors) if (id !== except && v.ws.readyState === 1) v.ws.send(data);
}
presenceWss.on('connection', (ws, req) => {
  const id = randomBytes(6).toString('hex');
  const name = (new URL(req.url ?? '/', 'http://x').searchParams.get('name') ?? actorOf(req)).slice(0, 40);
  const hue = parseInt(sha256(id).slice(0, 2), 16) * 1.4;
  const v = { ws, view: { id, name, color: `hsl(${Math.round(hue)} 80% 60%)`, x: 0, y: 0, z: 0, ry: 0, zone: 'city' } };
  visitors.set(id, v);
  ws.send(JSON.stringify({ t: 'welcome', you: id, visitors: [...visitors.values()].map((x) => x.view), strokes: state.whiteboard }));
  broadcastPresence({ t: 'join', visitor: v.view }, id);
  let last = 0;
  ws.on('message', (buf) => {
    let m;
    try {
      m = JSON.parse(String(buf));
    } catch {
      return;
    }
    if (m.t === 'pose') {
      const now = Date.now();
      if (now - last < 50) return;
      last = now;
      for (const k of ['x', 'y', 'z', 'ry']) if (typeof m[k] === 'number' && Number.isFinite(m[k])) v.view[k] = m[k];
      if (typeof m.zone === 'string') v.view.zone = m.zone.slice(0, 40);
      broadcastPresence({ t: 'pose', id, x: v.view.x, y: v.view.y, z: v.view.z, ry: v.view.ry, zone: v.view.zone }, id);
    } else if (m.t === 'signal' && typeof m.to === 'string' && visitors.has(m.to)) {
      const to = visitors.get(m.to);
      if (to.ws.readyState === 1) to.ws.send(JSON.stringify({ t: 'signal', from: id, data: m.data }));
    } else if (m.t === 'stroke' && Array.isArray(m.points) && m.points.length <= 4000) {
      const stroke = { by: v.view.name, color: String(m.color ?? '#0f172a').slice(0, 20), points: m.points.filter((n) => typeof n === 'number').slice(0, 4000) };
      state.whiteboard.push(stroke);
      if (state.whiteboard.length > 400) state.whiteboard.shift();
      saveState();
      broadcastPresence({ t: 'stroke', stroke });
    } else if (m.t === 'chat' && typeof m.text === 'string') {
      broadcastPresence({ t: 'chat', from: v.view.name, text: m.text.slice(0, 500), at: Date.now() });
    }
  });
  ws.on('close', () => {
    visitors.delete(id);
    broadcastPresence({ t: 'leave', id });
  });
});

// Agent Office terminals, in Cubefarm's /ws/term shape so Madinat's LiveTerminal reads both.
const aoTermWss = new WebSocketServer({ noServer: true });
aoTermWss.on('connection', (ws, req) => {
  const workerId = new URL(req.url ?? '/', 'http://x').searchParams.get('agent') ?? '';
  let bridge;
  try {
    bridge = aoMirror.attachTerm(workerId, (m) => ws.readyState === 1 && ws.send(JSON.stringify(m)));
  } catch {
    return ws.close();
  }
  ws.on('message', (buf) => {
    let m;
    try {
      m = JSON.parse(String(buf));
    } catch {
      return;
    }
    try {
      if (m.t === 'input') bridge.input(m.data);
      else if (m.t === 'resize') bridge.resize(Number(m.cols) || 80, Number(m.rows) || 24);
    } catch {
      /* office gone */
    }
  });
  ws.on('close', () => bridge.close());
});

server.on('upgrade', (req, socket, head) => {
  const p = new URL(req.url ?? '/', 'http://x').pathname;
  if (!hostOk(req) || !sameOrigin(req) || !authed(req)) return void socket.destroy();
  if (p === '/presence') return presenceWss.handleUpgrade(req, socket, head, (ws) => presenceWss.emit('connection', ws, req));
  if (p.startsWith('/cf/') && CUBEFARM) return proxyUpgrade(req, socket, head, CUBEFARM, req.url.slice(3));
  if (p.startsWith('/preview/') && CUBEFARM) return proxyUpgrade(req, socket, head, CUBEFARM, req.url);
  if (p === '/ao-term' && aoMirror) return aoTermWss.handleUpgrade(req, socket, head, (ws) => aoTermWss.emit('connection', ws, req));
  if (p.startsWith('/ao/') && AGENT_OFFICE) return proxyUpgrade(req, socket, head, AGENT_OFFICE, req.url.slice(3));
  socket.destroy();
});

// ---------- Beth on the orchestrator itself: auto-assign off while she sleeps, back on after ----------
async function cfFetch(method, p, body) {
  const r = await fetch(new URL(p, CUBEFARM), { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return r.ok;
}
async function bethTick() {
  if (!CUBEFARM || !mirror?.live) return;
  const quiet = bethQuiet();
  if (quiet && state.bethPaused.length === 0) {
    const floors = [...mirror.state.repos.values()].filter((r) => r.autoAssign);
    for (const r of floors) {
      if (await cfFetch('PATCH', `/api/repos/${encodeURIComponent(r.id)}`, { autoAssign: false }).catch(() => false)) state.bethPaused.push(r.id);
    }
    if (state.bethPaused.length) {
      saveState();
      tape.append({ actor: 'beth', action: 'quiet-hours-start', target: state.bethPaused.join(','), result: { status: 200, ok: true, held: true } });
    }
  } else if (!quiet && state.bethPaused.length) {
    for (const id of state.bethPaused) await cfFetch('PATCH', `/api/repos/${encodeURIComponent(id)}`, { autoAssign: true }).catch(() => false);
    tape.append({ actor: 'beth', action: 'quiet-hours-end', target: state.bethPaused.join(','), result: { status: 200, ok: true } });
    state.bethPaused = [];
    saveState();
  }
}

mirror?.start();
aoMirror?.start();
const bethTimer = setInterval(() => void bethTick(), 30_000);
mirror?.onChange(() => {
  if (!mirror.bethChecked) {
    mirror.bethChecked = true;
    void bethTick();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  🌇 Madinat gateway on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(`     orchestrator: ${ORCHESTRATOR}${CUBEFARM ? ` · Cubefarm ${CUBEFARM.origin}` : ''}${AGENT_OFFICE ? ` · Agent Office ${AGENT_OFFICE.origin}${aoMirror ? '' : ' (proxy seul : AGENT_OFFICE_PASSWORD manquant)'}` : ''}`);
  console.log(`     home: ${HOME} · auth: ${PASSWORD ? 'password' : 'off (loopback only!)'} · Beth ${QUIET[0]}h–${QUIET[1]}h ${TZ}\n`);
  if (!PASSWORD && HOST !== '127.0.0.1' && HOST !== 'localhost') console.log('  ⚠ listening beyond loopback without MADINAT_PASSWORD: anyone can drive your agents\n');
});

const shutdown = () => {
  clearInterval(bethTimer);
  mirror?.stop();
  aoMirror?.stop();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
};
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
