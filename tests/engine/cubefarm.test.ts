import { describe, expect, it } from 'vitest';
import { applyCfEvent, emptyCfState, parseWsUrl, toCity, type CfSnapshot } from '../../src/engine/adapters/cubefarm';
import { createCity, dropLive, ingestLive, tick } from '../../src/engine/sim';

const snap: CfSnapshot = {
  demo: true,
  repos: [
    { id: 'co/app', floor: 1, url: 'u', description: '', issues: [{ number: 1, title: 'Login', url: 'i1', labels: [] }, { number: 2, title: 'Cart', url: 'i2', labels: [] }], pulls: [{ number: 9, title: 'Fix login', url: 'p9', state: 'OPEN', closesIssues: [1] }] },
    { id: 'co/ops', floor: 2, url: 'u', description: '', issues: [{ number: 3, title: 'CI', url: 'i3', labels: [] }], pulls: [{ number: 4, title: 'Old', url: 'p4', state: 'MERGED' }] },
    { id: 'co/x', floor: 12, url: 'u', description: '', issues: [{ number: 5, title: 'Out of city', url: 'i5', labels: [] }], pulls: [] },
  ],
  agents: [
    { id: 'c', name: 'Boss', repoId: 'co/app', role: 'ceo', status: 'idle', task: null, issueNumber: null, issueTitle: null, prNumber: null },
    { id: 'a', name: 'Linus', repoId: 'co/app', role: 'agent', status: 'working', task: 'issue', issueNumber: 2, issueTitle: 'Cart', prNumber: null },
    { id: 'b', name: 'Ada', repoId: 'co/ops', role: 'agent', status: 'error', task: 'issue', issueNumber: 3, issueTitle: 'CI', prNumber: null },
  ],
  qa: [{ repoId: 'co/app', prNumber: 9, status: 'needs-human' }],
  requests: [],
};

describe('Cubefarm adapter (pure)', () => {
  it('maps floors to pavilions, issues/PRs to statuses, and keeps floors > 8 out', () => {
    const st = emptyCfState();
    applyCfEvent(st, { type: 'snapshot', data: snap });
    const { items, roster } = toCity(st);
    const byId = Object.fromEntries(items.map((i) => [i.id, i]));
    expect(byId['cf:co/app#1']).toBeUndefined(); // covered by PR #9
    expect(byId['cf:co/app#2']).toMatchObject({ pavilion: 'rd', status: 'in_progress', source: 'live' });
    expect(byId['cf:co/app!9'].status).toBe('blocked'); // QA needs a human
    expect(byId['cf:co/ops!4']).toMatchObject({ pavilion: 'operations', status: 'merged' });
    expect(items.some((i) => i.id.includes('co/x'))).toBe(false);
    expect(roster.find((a) => a.name === 'Boss')!.pavilion).toBeNull();
    expect(roster.find((a) => a.name === 'Ada')!.waiting).toBe(true);
  });
  it('folds patches and removals', () => {
    const st = emptyCfState();
    applyCfEvent(st, { type: 'snapshot', data: snap });
    expect(applyCfEvent(st, { type: 'agents', agents: [{ id: 'a', status: 'done' }] })).toBe(true);
    expect(st.agents.get('a')!.status).toBe('done');
    applyCfEvent(st, { type: 'qaRemoved', repoId: 'co/app', prNumber: 9 });
    expect(toCity(st).items.find((i) => i.id === 'cf:co/app!9')!.status).toBe('review');
    expect(applyCfEvent(st, { type: 'ticker', text: 'x' })).toBe(false);
  });
  it('only accepts websocket URLs', () => {
    expect(parseWsUrl('ws://127.0.0.1:4471/ws')).toBe('ws://127.0.0.1:4471/ws');
    expect(parseWsUrl('javascript:alert(1)')).toBeNull();
    expect(parseWsUrl('https://x')).toBeNull();
  });
});

describe('multi-origin live ingestion', () => {
  it('keeps origins apart and never advances them', () => {
    const s = createCity();
    const st = emptyCfState();
    applyCfEvent(st, { type: 'snapshot', data: snap });
    const c = toCity(st);
    ingestLive(s, c.items, 'cubefarm', c.roster);
    ingestLive(s, [{ id: 'o/r#1', kind: 'code', title: 'gh', pavilion: 'rd', status: 'backlog', assignee: null, source: 'live' }], 'github');
    for (let i = 0; i < 100; i++) tick(s, 5);
    expect(s.work.filter((w) => w.origin === 'cubefarm')).toHaveLength(c.items.length);
    expect(s.work.find((w) => w.id === 'cf:co/app#2')!.status).toBe('in_progress');
    expect(s.liveAgents).toHaveLength(3);
    dropLive(s, 'cubefarm');
    expect(s.work.some((w) => w.origin === 'cubefarm')).toBe(false);
    expect(s.work.some((w) => w.origin === 'github')).toBe(true);
    expect(s.liveAgents).toHaveLength(0);
  });
});
