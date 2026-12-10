import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catchUpMerges, diffFacts } from './mirror.mjs';

const state = (pulls, qa = [], agents = []) => ({
  demo: true,
  repos: new Map([['o/r', { id: 'o/r', floor: 1, pulls, issues: [] }]]),
  qa: new Map(qa.map((q) => [`${q.repoId}#${q.prNumber}`, q])),
  agents: new Map(agents.map((a) => [a.id, a])),
  pendingHires: new Set(),
});

test('a PR turning MERGED is a merge; a new PR is pr-opened', () => {
  const before = state([{ number: 1, state: 'OPEN', title: 'a' }]);
  const after = state([
    { number: 1, state: 'MERGED', title: 'a' },
    { number: 2, state: 'OPEN', title: 'b' },
  ]);
  assert.deepEqual(diffFacts(before, after, 5).map((f) => `${f.kind}:${f.pr}`), ['merge:1', 'pr-opened:2']);
});

test('QA verdicts, hires and cost deltas', () => {
  const a = { id: 'a', name: 'Ada', repoId: 'o/r', costUsd: 1 };
  const before = state([], [{ repoId: 'o/r', prNumber: 1, status: 'testing' }], [a]);
  const after = state([], [{ repoId: 'o/r', prNumber: 1, status: 'passed' }], [{ ...a, costUsd: 1.5 }, { id: 'b', name: 'Bob', repoId: 'o/r', costUsd: 0 }]);
  const kinds = diffFacts(before, after, 5).map((f) => f.kind);
  assert.deepEqual(kinds, ['qa-passed', 'cost', 'hire']);
});

test('after a gateway restart, merges of PRs seen open are caught up once', () => {
  const st = { repos: new Map([['o/r', { id: 'o/r', pulls: [{ number: 17, state: 'MERGED', title: 't' }, { number: 3, state: 'MERGED', title: 'old' }] }]]) };
  const events = [{ kind: 'pr-opened', repo: 'o/r', pr: 17 }];
  const facts = catchUpMerges(st, events, 5);
  assert.deepEqual(facts, [{ at: 5, kind: 'merge', repo: 'o/r', pr: 17, title: 't', caughtUp: true }]);
  assert.deepEqual(catchUpMerges(st, [...events, ...facts]), []);
});
