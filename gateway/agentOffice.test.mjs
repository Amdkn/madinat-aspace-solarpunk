import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyAoMsg, emptyAoState, toAoSnapshot } from '../src/orchestrator/agentOfficeMapper.ts';
import { freeDesk } from './agentOffice.mjs';

const welcome = {
  t: 'welcome',
  you: 'p1',
  version: '0.1.0',
  floors: [
    { id: 'a', name: 'alpha', repo: 'o/alpha', dir: '/x/alpha', workers: 1, busy: 1 },
    { id: 'b', name: 'beta', dir: '/x/beta', workers: 0, busy: 0 },
  ],
  floor: 'a',
  workers: [{ id: 'w1', kind: 'agent', provider: 'claude', deskId: 'desk-1', name: 'Nora', color: '#f00', status: 'working', createdAt: 1, task: { name: 'Fix login', summary: '' }, usage: { cost: 0.42 } }],
  issues: { items: [{ number: 3, title: 'Bug', labels: [{ name: 'bug' }] }] },
  pulls: { items: [{ number: 4, title: 'Fix', isDraft: true }] },
};

test('welcome becomes floors and agents on the floor the mirror stands on', () => {
  const st = emptyAoState();
  assert.equal(applyAoMsg(st, welcome), true);
  const s = toAoSnapshot(st, 9);
  assert.equal(s.source, 'agentOffice');
  assert.deepEqual(s.floors.map((f) => [f.floor, f.repoId, f.openIssues, f.openPulls]), [[1, 'o/alpha', 1, 1], [2, 'beta', 0, 0]]);
  assert.equal(s.agents[0].floor, 1);
  assert.equal(s.agents[0].task, 'Fix login');
  assert.equal(s.agents[0].costUsd, 0.42);
  assert.deepEqual(s.floors[0].issues[0].labels, ['bug']);
});

test('needs_input is a wait for the founder; removal and unknown frames', () => {
  const st = emptyAoState();
  applyAoMsg(st, welcome);
  applyAoMsg(st, { t: 'worker.update', worker: { ...welcome.workers[0], status: 'needs_input', waitingSince: 50 } });
  assert.deepEqual(toAoSnapshot(st).agents[0].waiting, { reason: 'needs-input', since: 50 });
  assert.equal(applyAoMsg(st, { t: 'dog', x: 1 }), false);
  applyAoMsg(st, { t: 'worker.remove', workerId: 'w1' });
  assert.equal(toAoSnapshot(st).agents.length, 0);
});

test('freeDesk picks the first vacant desk', () => {
  assert.equal(freeDesk([{ deskId: 'desk-1' }, { deskId: 'desk-3' }]), 'desk-2');
  assert.equal(freeDesk([{ deskId: 'desk-1' }], 1), null);
});
