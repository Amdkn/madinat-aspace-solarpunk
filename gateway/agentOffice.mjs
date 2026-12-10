// The gateway's own connection to an Agent Office (ADR-001, adapter #2). Agent Office's /ws wants a signed-in
// session from a page of its own origin, so the browser can't reach it through a plain proxy: the gateway signs
// in with AGENT_OFFICE_PASSWORD, keeps one websocket, folds its frames with Madinat's pure mapper, and relays
// the few commands Madinat sends (worker.prompt, worker.spawn) plus a terminal bridge in Cubefarm's /ws/term shape.
import WebSocket from 'ws';
import { applyAoMsg, emptyAoState, toAoSnapshot } from '../src/orchestrator/agentOfficeMapper.ts';

/** Pure: which desks are free, in Agent Office's own order (desk-1, desk-2, …). */
export function freeDesk(workers, count = 40) {
  const taken = new Set([...workers].map((w) => w.deskId));
  for (let n = 1; n <= count; n++) if (!taken.has(`desk-${n}`)) return `desk-${n}`;
  return null;
}

export class AgentOfficeMirror {
  constructor(baseUrl, password, log = console.log) {
    this.base = new URL(baseUrl);
    this.password = password;
    this.log = log;
    this.state = emptyAoState();
    this.live = false;
    this.ws = null;
    this.cookie = null;
    this.version = null;
    /** workerId -> Set of relay callbacks (terminal bridge). */
    this.terms = new Map();
    this.stopped = false;
  }

  snapshot() {
    return toAoSnapshot(this.state);
  }

  async login() {
    const origin = this.base.origin;
    const r = await fetch(`${origin}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ password: this.password }) });
    if (!r.ok) throw new Error(`Agent Office a refusé la connexion (${r.status})`);
    this.cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
  }

  start() {
    const open = async () => {
      if (this.stopped) return;
      try {
        if (!this.cookie) await this.login();
      } catch (e) {
        this.log(`agent-office: ${e.message}`);
        setTimeout(open, 5000);
        return;
      }
      const wsUrl = `${this.base.protocol === 'https:' ? 'wss' : 'ws'}://${this.base.host}/ws`;
      const ws = new WebSocket(wsUrl, { headers: { cookie: this.cookie, origin: this.base.origin }, handshakeTimeout: 10000 });
      this.ws = ws;
      ws.on('open', () => this.log(`agent-office: connected to ${wsUrl}`));
      ws.on('unexpected-response', (_req, res) => {
        this.log(`agent-office: websocket refused (${res.statusCode})`);
        if (res.statusCode === 401) this.cookie = null;
        // With this listener ws no longer aborts by itself: end the attempt so 'close' schedules the retry.
        res.resume();
        ws.terminate();
      });
      ws.on('message', (buf) => {
        let m;
        try {
          m = JSON.parse(String(buf));
        } catch {
          return;
        }
        if (m.t === 'welcome') {
          this.live = true;
          this.version = m.version;
          // After a reconnect, open browser terminals must be attached again or they go silent.
          for (const id of this.terms.keys()) ws.send(JSON.stringify({ t: 'worker.attach', workerId: id }));
        }
        if ((m.t === 'term.snapshot' || m.t === 'term.data') && this.terms.has(m.workerId)) {
          for (const fn of this.terms.get(m.workerId)) fn(m);
        }
        applyAoMsg(this.state, m);
      });
      ws.on('close', () => {
        this.live = false;
        if (!this.stopped) setTimeout(open, 3000);
      });
      ws.on('error', () => {});
    };
    void open();
  }

  send(msg) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) throw new Error('Agent Office injoignable');
    this.ws.send(JSON.stringify(msg));
  }

  /** Madinat's commands, translated. Returns what to receipt. */
  command(body) {
    switch (body?.t) {
      case 'prompt': {
        if (!this.state.workers.has(body.workerId)) throw new Error('worker inconnu');
        this.send({ t: 'worker.prompt', workerId: body.workerId, prompt: String(body.prompt ?? '').slice(0, 8000) });
        return { action: 'message-agent', target: `ao/workers/${body.workerId}` };
      }
      case 'spawn': {
        // The mirror stands on one floor: a hire meant for another floor would land on the wrong repo.
        const here = this.state.floors.find((f) => f.id === this.state.here);
        const hereRepo = here ? (here.repo ?? here.name) : null;
        if (body.repoId && hereRepo && body.repoId !== hereRepo) throw new Error(`Agent Office est sur l’étage ${hereRepo}, pas ${body.repoId}`);
        const deskId = freeDesk(this.state.workers.values());
        if (!deskId) throw new Error('plus de bureau libre');
        const kind = body.kind === 'shell' ? 'shell' : 'agent';
        this.send({ t: 'worker.spawn', deskId, kind, prompt: body.prompt ? String(body.prompt).slice(0, 8000) : undefined, worktree: kind === 'agent' });
        return { action: 'hire', target: `ao/desks/${deskId}` };
      }
      default:
        throw new Error('commande Agent Office inconnue');
    }
  }

  /** Terminal bridge: Agent Office's term.* frames for one worker, in Cubefarm's /ws/term shape. */
  attachTerm(workerId, sendToBrowser) {
    const fn = (m) => {
      if (m.t === 'term.snapshot') sendToBrowser({ t: 'snapshot', data: m.data, cols: m.cols, rows: m.rows, live: this.state.workers.get(workerId)?.status === 'working' });
      else sendToBrowser({ t: 'data', data: m.data });
    };
    if (!this.state.workers.has(workerId)) throw new Error('worker inconnu');
    this.send({ t: 'worker.attach', workerId });
    if (!this.terms.has(workerId)) this.terms.set(workerId, new Set());
    this.terms.get(workerId).add(fn);
    return {
      input: (data) => this.send({ t: 'term.input', workerId, data: String(data).slice(0, 4096) }),
      resize: (cols, rows) => this.send({ t: 'term.resize', workerId, cols, rows }),
      close: () => {
        const set = this.terms.get(workerId);
        set?.delete(fn);
        if (set && set.size === 0) {
          this.terms.delete(workerId);
          try {
            this.send({ t: 'worker.detach', workerId });
          } catch {
            /* gone */
          }
        }
      },
    };
  }

  stop() {
    this.stopped = true;
    this.ws?.close();
  }
}
