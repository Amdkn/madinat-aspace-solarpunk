import { describe, expect, it } from 'vitest';
import { aoToCity, applyAoMsg, emptyAoState } from '../../src/engine/adapters/agentOffice';

const welcome = {
  t: 'welcome',
  version: '0.1.0',
  floors: [{ id: 'app', name: 'app', repo: 'co/app' }, { id: 'ops', name: 'ops', repo: 'co/ops' }],
  floor: 'app',
  workers: [
    { id: 'w1', kind: 'agent', deskId: 'desk-1', name: 'Ada', status: 'working', task: { name: 'Fix login' }, pr: { number: 7, url: 'p7' } },
    { id: 'w2', kind: 'shell', deskId: 'desk-2', name: 'Pixel', status: 'needs_input' },
  ],
  issues: { items: [{ number: 1, title: 'Login', url: 'i1', assignees: [{}] }, { number: 2, title: 'Cart' }] },
  pulls: { items: [{ number: 7, title: 'Fix login', url: 'p7', state: 'OPEN' }, { number: 3, title: 'Old', state: 'MERGED' }] },
};

describe('Agent Office adapter (pure)', () => {
  it('folds welcome and maps the floor it stands on to a pavilion', () => {
    const st = emptyAoState();
    expect(applyAoMsg(st, welcome)).toBe(true);
    const { items, roster } = aoToCity(st);
    const by = Object.fromEntries(items.map((i) => [i.id, i]));
    expect(by['ao:co/app#1']).toMatchObject({ pavilion: 'rd', status: 'in_progress', source: 'live' });
    expect(by['ao:co/app#2'].status).toBe('backlog');
    expect(by['ao:co/app!7'].title).toContain('ouverte depuis un bureau');
    expect(by['ao:co/app!3'].status).toBe('merged');
    expect(roster.map((a) => [a.name, a.waiting, a.origin])).toEqual([['Ada', false, 'agentoffice'], ['Pixel', true, 'agentoffice']]);
    expect(roster[0].task).toBe('Fix login');
  });
  it('follows worker patches, removals, board updates and floor changes', () => {
    const st = emptyAoState();
    applyAoMsg(st, welcome);
    applyAoMsg(st, { t: 'worker.update', worker: { id: 'w3', kind: 'shell', deskId: 'desk-3', name: 'Neo', status: 'idle' } });
    applyAoMsg(st, { t: 'worker.remove', workerId: 'w2' });
    applyAoMsg(st, { t: 'gh.issues', state: { items: [] } });
    let c = aoToCity(st);
    expect(c.roster.map((a) => a.name)).toEqual(['Ada', 'Neo']);
    expect(c.items.every((i) => i.id.includes('!'))).toBe(true);
    applyAoMsg(st, { t: 'floor.enter', floor: 'ops', workers: [], issues: { items: [{ number: 9, title: 'CI' }] }, pulls: { items: [] } });
    c = aoToCity(st);
    expect(c.items[0]).toMatchObject({ id: 'ao:co/ops#9', pavilion: 'operations' });
    expect(applyAoMsg(st, { t: 'jukebox' })).toBe(false);
  });
  it('maps nothing when it stands on no known floor', () => {
    const st = emptyAoState();
    applyAoMsg(st, { t: 'floors', floors: [] });
    expect(aoToCity(st)).toEqual({ items: [], roster: [] });
  });
});
