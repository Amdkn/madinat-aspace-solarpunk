import { describe, expect, it } from 'vitest';
import { mergePull, messageCeo, parseCfId } from '../../src/engine/adapters/cubefarmCommands';
import { applyCfEvent, emptyCfState, toCity } from '../../src/engine/adapters/cubefarm';

const fake = (status: number, body: string) => {
  const calls: { url: string; body: string }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: String(init.body) });
    return new Response(body, { status });
  }) as unknown as typeof fetch;
  return { f, calls };
};

describe('Cubefarm commands', () => {
  it('parses only cubefarm item ids', () => {
    expect(parseCfId('cf:demo-co/pixel-todo!45')).toEqual({ repo: 'demo-co/pixel-todo', number: 45, kind: 'pull' });
    expect(parseCfId('cf:demo-co/pixel-todo#3')!.kind).toBe('issue');
    expect(parseCfId('o/r#1')).toBeNull();
    expect(parseCfId('cf:../../x!1')).toBeNull();
  });
  it('merges through the relay with the repo encoded, and reports server refusals as failures', async () => {
    const ok = fake(200, '{"ok":true}');
    const r = await mergePull('/cubefarm', { repo: 'demo-co/app', number: 7, kind: 'pull' }, ok.f);
    expect(r.ok).toBe(true);
    expect(ok.calls[0].url).toBe('/cubefarm/api/repos/demo-co%2Fapp/pulls/7/merge');
    const refused = fake(200, '{"ok":false,"error":"checks failing"}');
    expect((await mergePull('/cubefarm', { repo: 'a/b', number: 1, kind: 'pull' }, refused.f)).ok).toBe(false);
    const down = fake(502, 'Bad Gateway');
    expect((await messageCeo('/cubefarm', 'hello', down.f)).ok).toBe(false);
  });
  it('never marks a red build ready to merge', () => {
    const st = emptyCfState();
    applyCfEvent(st, {
      type: 'snapshot',
      data: {
        demo: true,
        repos: [{ id: 'a/b', floor: 1, url: '', description: '', issues: [], pulls: [{ number: 2, title: 'x', url: '', state: 'OPEN', checks: 'failing' }, { number: 3, title: 'y', url: '', state: 'OPEN', checks: 'passing' }] }],
        agents: [],
        qa: [{ repoId: 'a/b', prNumber: 2, status: 'passed' }, { repoId: 'a/b', prNumber: 3, status: 'passed' }],
        requests: [],
      },
    });
    const items = toCity(st).items;
    expect(items.find((i) => i.id === 'cf:a/b!2')!.status).toBe('fix');
    expect(items.find((i) => i.id === 'cf:a/b!3')!.status).toBe('ready');
  });
});

describe('Cubefarm lobby (hire requests)', () => {
  it('lists pending requests with their pavilion, and the floor of each pavilion', () => {
    const st = emptyCfState();
    applyCfEvent(st, {
      type: 'snapshot',
      data: {
        demo: true,
        repos: [{ id: 'co/app', floor: 1, url: '', description: '', issues: [], pulls: [] }, { id: 'co/ops', floor: 2, url: '', description: '', issues: [], pulls: [] }],
        agents: [],
        qa: [],
        requests: [
          { id: 'r1', kind: 'hire', repoId: 'co/app', name: 'Holmes', reason: 'backlog', status: 'pending' },
          { id: 'r2', kind: 'hire', repoId: 'co/ops', name: 'Poirot', reason: '', status: 'approved' },
        ],
      },
    });
    let c = toCity(st);
    expect(c.requests).toEqual([{ id: 'r1', kind: 'hire', name: 'Holmes', reason: 'backlog', pavilion: 'rd' }]);
    expect(c.floors).toEqual({ rd: 'co/app', operations: 'co/ops' });
    applyCfEvent(st, { type: 'request', request: { id: 'r1', kind: 'hire', repoId: 'co/app', name: 'Holmes', status: 'approved' } });
    c = toCity(st);
    expect(c.requests).toHaveLength(0);
  });
  it('rejects malformed request ids before any network call', async () => {
    const { decideRequest, hireAgent } = await import('../../src/engine/adapters/cubefarmCommands');
    const calls: string[] = [];
    const f = (async (u: string) => (calls.push(u), new Response('{"ok":true}'))) as unknown as typeof fetch;
    expect((await decideRequest('/cubefarm', '../../admin', true, f)).ok).toBe(false);
    expect(calls).toHaveLength(0);
    expect((await decideRequest('/cubefarm', '5915ebe4-7603-4062-811d-2b828804d2a4', false, f)).ok).toBe(true);
    expect(calls[0]).toBe('/cubefarm/api/requests/5915ebe4-7603-4062-811d-2b828804d2a4/reject');
    await hireAgent('/cubefarm', 'demo-co/app', 'Mariam', f);
    expect(calls[1]).toBe('/cubefarm/api/repos/demo-co%2Fapp/agents');
  });
});
