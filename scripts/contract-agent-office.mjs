// Contract test (S4.1): Madinat's Agent Office mirror + mapper against a real `agent-office`. It signs in, reads the
// welcome, hires a plain *shell* worker (no AI, no cost), reads its terminal through the bridge, types a command,
// and checks the answer comes back, then sends the worker home. Fails loudly if Agent Office's protocol drifts
// from src/orchestrator/agentOfficeContract.ts.
// Usage: AGENT_OFFICE_URL=http://127.0.0.1:4600 AGENT_OFFICE_PASSWORD=… npm run contract:agent-office
import assert from 'node:assert/strict';
import { AgentOfficeMirror } from '../gateway/agentOffice.mjs';

const url = process.env.AGENT_OFFICE_URL ?? 'http://127.0.0.1:4600';
const password = process.env.AGENT_OFFICE_PASSWORD ?? '';
assert.ok(password, 'AGENT_OFFICE_PASSWORD manque');
const m = new AgentOfficeMirror(url, password, () => {});
const until = async (what, ok, ms = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = ok();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`délai dépassé : ${what}`);
};

m.start();
await until('welcome', () => m.live);
let s = m.snapshot();
assert.equal(s.source, 'agentOffice');
assert.ok(s.floors.length >= 1, 'aucun étage');
console.log(`welcome ok · Agent Office ${m.version} · ${s.floors.length} étage(s) · ${s.agents.length} worker(s)`);

const before = new Set(m.state.workers.keys());
m.command({ t: 'spawn', kind: 'shell' });
const worker = await until('worker.update du shell recruté', () => [...m.state.workers.values()].find((w) => !before.has(w.id) && w.kind === 'shell'));
s = m.snapshot();
const agent = s.agents.find((a) => a.id === worker.id);
assert.ok(agent, 'le worker n’apparaît pas dans le snapshot Madinat');
assert.equal(agent.cli, 'shell');
assert.equal(agent.floor, 1);
console.log(`spawn ok · ${worker.name} au ${worker.deskId} · statut ${worker.status} → ${agent.status}`);

let screen = '';
const bridge = m.attachTerm(worker.id, (msg) => {
  assert.ok(msg.t === 'snapshot' || msg.t === 'data', `trame inattendue ${msg.t}`);
  screen += msg.data;
});
await until('term.snapshot', () => screen.length > 0);
const marker = `madinat-${Date.now().toString(36)}`;
bridge.input(`echo ${marker}\r`);
await until('écho du marqueur dans le terminal', () => screen.split(marker).length > 2);
console.log('terminal ok · le marqueur tapé revient par le pont');
bridge.close();

m.send({ t: 'worker.kill', workerId: worker.id, cleanup: 'all' });
await until('worker.remove', () => !m.state.workers.has(worker.id));
console.log('renvoi ok · worker retiré');
m.stop();
console.log('CONTRAT AGENT OFFICE OK');
process.exit(0);
