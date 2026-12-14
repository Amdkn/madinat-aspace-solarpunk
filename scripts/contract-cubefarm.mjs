// Contract test: the Cubefarm adapter against a REAL `cubefarm --demo` (no mock). Fails loudly if Cubefarm's
// websocket stops matching src/adapters/cubefarm.ts.
//   SWARM_HOME=/tmp/cf npx cubefarm@0.3.20 --demo --floors 8 --agents 4 --port 4471 --no-open &
//   CUBEFARM_WS=ws://127.0.0.1:4471/ws npm run contract:cubefarm
import assert from 'node:assert/strict';
import { applyCfEvent, emptyCfState, toCity } from '../src/adapters/cubefarm.ts';

const url = process.env.CUBEFARM_WS ?? 'ws://127.0.0.1:4471/ws';
const LISTEN_MS = Number(process.env.LISTEN_MS ?? 6000);
const st = emptyCfState();
const seen = new Map();
let snapshot = null;

const ws = new WebSocket(url);
await new Promise((resolve, reject) => {
  ws.onerror = () => reject(new Error(`cannot reach ${url}`));
  ws.onmessage = (m) => {
    const ev = JSON.parse(String(m.data));
    seen.set(ev.type, (seen.get(ev.type) ?? 0) + 1);
    if (ev.type === 'snapshot' && !snapshot) {
      snapshot = ev.data;
      for (const k of ['demo', 'repos', 'agents', 'qa', 'requests']) assert.ok(k in snapshot, `snapshot.${k} missing`);
      for (const r of snapshot.repos) for (const k of ['id', 'floor', 'issues', 'pulls', 'url']) assert.ok(k in r, `repo.${k} missing`);
      for (const a of snapshot.agents) for (const k of ['id', 'name', 'repoId', 'role', 'status', 'task', 'issueNumber', 'issueTitle', 'prNumber']) assert.ok(k in a, `agent.${k} missing (${a.name})`);
      setTimeout(resolve, LISTEN_MS);
    }
    applyCfEvent(st, ev);
  };
});
ws.close();

const { items, roster } = toCity(st);
assert.ok(snapshot, 'no snapshot');
assert.ok(items.length > 0, 'no work item mapped');
assert.ok(items.every((i) => i.source === 'live' && i.id.startsWith('cf:')), 'items must be live cf:*');
const pavilions = new Set(items.map((i) => i.pavilion));
assert.ok(pavilions.size >= Math.min(8, snapshot.repos.length), `only ${pavilions.size} pavilions fed`);
assert.equal(roster.filter((a) => a.pavilion === null).length, snapshot.agents.filter((a) => a.role === 'ceo').length, 'CEO sits in the dome');
const inProgress = items.filter((i) => i.status === 'in_progress').length;
console.log(`events: ${[...seen].map(([k, v]) => `${k}×${v}`).join(' ')}`);
console.log(`demo=${snapshot.demo} repos=${snapshot.repos.length} agents=${roster.length} items=${items.length} pavilions=${pavilions.size} in_progress=${inProgress}`);
console.log('contract OK');
