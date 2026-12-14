// Contract test (S0.3): Madinat's Cubefarm mapper against a real `cubefarm --demo`. Fails loudly if Cubefarm's
// websocket stops matching what src/orchestrator/cubefarmContract.ts expects.
// Usage: CUBEFARM_WS=ws://127.0.0.1:4471/ws npm run contract:cubefarm
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { applyCfEvent, emptyCfState, toSnapshot } from '../src/orchestrator/cubefarmMapper.ts';
import { waitingAgents } from '../src/orchestrator/port.ts';

const url = process.env.CUBEFARM_WS ?? 'ws://127.0.0.1:4471/ws';
const LISTEN_MS = Number(process.env.LISTEN_MS ?? 8000);
const st = emptyCfState();
const seen = new Map();
let snapshotAt = 0;

const ws = new WebSocket(url);
const done = new Promise((resolve, reject) => {
  ws.on('error', reject);
  ws.on('message', (buf) => {
    const ev = JSON.parse(String(buf));
    seen.set(ev.type, (seen.get(ev.type) ?? 0) + 1);
    if (ev.type === 'snapshot') {
      snapshotAt = Date.now();
      const d = ev.data;
      for (const k of ['demo', 'repos', 'agents', 'qa', 'requests']) assert.ok(k in d, `snapshot.${k} manque`);
      for (const r of d.repos) for (const k of ['id', 'floor', 'issues', 'pulls', 'description', 'url']) assert.ok(k in r, `repo.${k} manque`);
      for (const a of d.agents)
        for (const k of ['id', 'name', 'repoId', 'role', 'status', 'task', 'prNumber', 'issueTitle', 'costUsd', 'endedAt']) assert.ok(k in a, `agent.${k} manque (${a.name})`);
      // Drive one real command (demo only) so patches must flow: file an issue for an idle agent of floor 1.
      const idle = d.agents.find((a) => a.role === 'agent' && (a.status === 'idle' || a.status === 'done'));
      if (d.demo && idle) {
        const http = url.replace(/^ws/, 'http').replace(/\/ws$/, '');
        fetch(`${http}/api/repos/${encodeURIComponent(idle.repoId)}/issues`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ title: 'Contrat Madinat : issue de test', body: 'Créée par scripts/contract-cubefarm.mjs (démo).', assignTo: idle.id }),
        })
          .then((r) => r.json().then((j) => console.error(`issue pour ${idle.name}: ${r.status} ${JSON.stringify(j).slice(0, 120)}`)))
          .catch((e) => console.error('issue failed', e.message));
      }
      setTimeout(() => resolve(), LISTEN_MS);
    }
    applyCfEvent(st, ev);
  });
});

await done;
ws.close();
const snap = toSnapshot(st);
assert.equal(snap.source, 'cubefarm');
assert.ok(snapshotAt > 0, 'aucun snapshot reçu');
assert.ok(snap.floors.length >= 1, 'aucun étage');
assert.deepEqual(snap.floors.map((f) => f.floor), [...snap.floors.map((f) => f.floor)].sort((a, b) => a - b), 'étages non triés');
const ceo = snap.agents.filter((a) => a.role === 'ceo');
assert.equal(ceo.length, 1, 'il faut exactement un CEO');
assert.equal(ceo[0].floor, null, 'le CEO est au lobby (floor null)');
for (const a of snap.agents.filter((x) => x.role === 'agent')) {
  assert.ok(a.floor != null && snap.floors.some((f) => f.floor === a.floor), `${a.name} sans étage connu`);
  assert.ok(a.floor <= 8, `${a.name} est à l'étage ${a.floor} : Madinat n'a que 8 pavillons`);
  assert.equal(typeof a.task, 'string');
}
for (const w of waitingAgents(snap)) assert.ok(['pr-ready', 'qa-needs-human', 'error', 'sign-in', 'hire-request'].includes(w.waiting.reason));
assert.ok((seen.get('agents') ?? 0) + (seen.get('agent') ?? 0) > 0, `aucun patch d'agent en ${LISTEN_MS} ms : la démo ne bouge pas ?`);
console.log(
  JSON.stringify(
    {
      ok: true,
      url,
      events: Object.fromEntries(seen),
      floors: snap.floors.map((f) => `${f.floor}:${f.repoId} (${f.openIssues} issues, ${f.openPulls} PR)`),
      agents: snap.agents.length,
      waiting: waitingAgents(snap).map((a) => `${a.name}: ${a.waiting.reason}`),
    },
    null,
    1,
  ),
);
