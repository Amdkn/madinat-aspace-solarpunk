import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyCommand, cycleWeek, isQuietHour, jerryHolds, scorecard, weekBounds } from './rules.mjs';

test('dispatch commands are recognised, reads are not commands', () => {
  assert.deepEqual(classifyCommand('POST', '/api/agents/abc/assign'), { action: 'assign', dispatch: true, target: 'agents/abc/assign' });
  assert.equal(classifyCommand('POST', '/api/repos/o%2Fr/pulls/4/merge').dispatch, false);
  assert.equal(classifyCommand('POST', '/api/repos/o%2Fr/pulls/4/merge').target, 'repos/o/r/pulls/4/merge');
  assert.equal(classifyCommand('GET', '/api/state'), null);
});

test('Beth sleeps 00h-05h in the founder’s time zone', () => {
  assert.equal(isQuietHour(new Date('2026-12-10T23:30:00Z'), 'Europe/Paris'), true); // 00:30 Paris
  assert.equal(isQuietHour(new Date('2026-12-10T04:10:00Z'), 'Europe/Paris'), false); // 05:10 Paris
  assert.equal(isQuietHour(new Date('2026-12-10T12:00:00Z'), 'Europe/Paris'), false);
  assert.equal(isQuietHour(new Date('2026-12-10T21:30:00Z'), 'UTC', [22, 6]), false);
  assert.equal(isQuietHour(new Date('2026-12-10T23:30:00Z'), 'UTC', [22, 6]), true);
});

test('Jerry holds when a gauge is under 3', () => {
  assert.deepEqual(jerryHolds({ sante: 7, social: 2, joie: 7, cash: 1 }), ['social', 'cash']);
  assert.deepEqual(jerryHolds({ sante: 3 }), []);
});

test('12WY calendar: S01 = 12 Oct 2026, S09 contains 10 Dec 2026, S12 ends 3 Jan 2027', () => {
  assert.equal(cycleWeek(new Date('2026-10-12T00:00:00Z')), 1);
  assert.equal(cycleWeek(new Date('2026-12-10T12:00:00Z')), 9);
  assert.equal(cycleWeek(new Date('2027-01-03T23:00:00Z')), 12);
  assert.equal(cycleWeek(new Date('2026-10-01T00:00:00Z')), 0);
  assert.equal(new Date(weekBounds(12).end - 1).toISOString().slice(0, 10), '2027-01-03');
});

test('scorecard counts only its week', () => {
  const at = Date.parse('2026-12-10T12:00:00Z');
  const ev = [{ at, kind: 'merge' }, { at, kind: 'qa-passed' }, { at: at - 30 * 864e5, kind: 'merge' }, { at, kind: 'cost', usd: 1.234 }];
  const rec = [{ at: new Date(at).toISOString(), result: { held: true } }];
  const sc = scorecard(9, rec, ev, { tactics: [{ week: 9, done: true }, { week: 9, done: false }, { week: 10, done: true }] });
  assert.equal(sc.merges, 1);
  assert.equal(sc.qaPassed, 1);
  assert.equal(sc.costUsd, 1.23);
  assert.equal(sc.held, 1);
  assert.equal(sc.execution, 50);
});
