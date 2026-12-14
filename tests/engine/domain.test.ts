import { describe, expect, it } from 'vitest';
import { angleOf, navigableWater, polar, sectorOf, walkable, zoneAt } from '../../src/engine/layout';
import { PAVILIONS, RECIPES } from '../../src/engine/ontology';
import { OFFERS, TIERS, CAPABILITIES, DOMAINS } from '../../src/data/bd01Catalogue';
import {
  burnoutRisk,
  commissionEnclave,
  createCity,
  decideOne,
  deserialize,
  grantBatchGo,
  ingestLive,
  serialize,
  sunFactor,
  tick,
} from '../../src/engine/sim';
import { parseRepo, pavilionFor, statusFor, toWorkItems } from '../../src/engine/adapters/github';

function run(s: ReturnType<typeof createCity>, gameMinutes: number) {
  for (let i = 0; i < gameMinutes; i += 5) tick(s, 5);
}

describe('canonical layout', () => {
  it('keeps the radii of the Art Bible', () => {
    expect(zoneAt({ x: 0, z: 0 })).toBe('dome');
    expect(zoneAt(polar(30, 60))).toBe('lagoon');
    expect(zoneAt(polar(90, 60))).toBe('bridge');
    expect(zoneAt(polar(10, 98))).toBe('pavilions');
    expect(zoneAt(polar(10, 133))).toBe('boulevard');
    expect(zoneAt(polar(10, 160))).toBe('crown');
    expect(zoneAt(polar(10, 196))).toBe('periphery');
  });
  it('lets pedestrians cross water only on bridges', () => {
    expect(walkable(polar(45, 60))).toBe(false);
    expect(walkable(polar(0, 60))).toBe(true);
    expect(navigableWater(polar(45, 60))).toBe(true);
  });
  it('round-trips polar coordinates and sectors', () => {
    expect(angleOf(polar(135, 50))).toBeCloseTo(135);
    expect(sectorOf(91)).toBe(2);
    expect(new Set(PAVILIONS.map((p) => sectorOf(p.angleDeg))).size).toBe(8);
  });
});

describe('ontology and BD01 scope (no scope reduction)', () => {
  it('has 8 pavilions, 6 offers x 4 tiers x 8 capabilities x 8 domains', () => {
    expect(PAVILIONS).toHaveLength(8);
    expect(OFFERS).toHaveLength(6);
    expect(TIERS).toHaveLength(4);
    expect(CAPABILITIES).toHaveLength(8);
    expect(DOMAINS).toHaveLength(8);
  });
  it('production recipes form an acyclic chain over every pavilion', () => {
    const produced = new Set(PAVILIONS.map((p) => p.produces));
    expect(produced.size).toBe(8);
    for (const r of Object.values(RECIPES)) for (const n of r.needs) expect(produced.has(n)).toBe(true);
  });
});

describe('Civilization Engine', () => {
  it('is deterministic for a seed', () => {
    const a = createCity(7);
    const b = createCity(7);
    run(a, 600);
    run(b, 600);
    expect(serialize(a)).toBe(serialize(b));
  });
  it('sun drives solar output: nothing at midnight, peak at noon', () => {
    expect(sunFactor(0)).toBe(0);
    expect(sunFactor(12)).toBeCloseTo(1);
  });
  it('agents rest at night and work by day (Anti-Burnout)', () => {
    const s = createCity();
    run(s, 4 * 60); // 07:00 -> 11:00
    expect(s.agents.filter((a) => a.activity === 'working').length).toBeGreaterThan(10);
    run(s, 12 * 60); // -> 23:00
    expect(s.agents.every((a) => a.activity === 'resting')).toBe(true);
  });
  it('production chain ships work and moves packages downstream over three days', () => {
    const s = createCity(3);
    run(s, 3 * 1440);
    const total = Object.values(s.shipped).reduce((x, y) => x + (y ?? 0), 0);
    expect(total).toBeGreaterThan(5);
    expect(s.shipped.lead ?? 0).toBeGreaterThan(0);
    expect(s.journal.some((j) => j.type === 'gong')).toBe(true);
  });
  it('two failed reviews escalate to an unblock decision and batch GO costs 2 points', () => {
    const s = createCity(11);
    let guard = 0;
    while (!s.approvals.some((a) => a.kind === 'unblock') && guard++ < 6000) tick(s, 5);
    expect(s.approvals.some((a) => a.kind === 'unblock')).toBe(true);
    const blocked = s.work.find((w) => w.status === 'blocked');
    expect(blocked?.reviewFails).toBeGreaterThanOrEqual(2);
    s.attention.points = 6;
    const n = grantBatchGo(s);
    expect(n).toBeGreaterThan(0);
    expect(s.attention.points).toBe(4);
    expect(s.approvals).toHaveLength(0);
  });
  it('construction needs a sovereign GO, then builds and adds solar roofs', () => {
    const s = createCity();
    const e = commissionEnclave(s, 'MKT-02', 30, 196);
    expect(e.status).toBe('awaiting_go');
    run(s, 60);
    expect(s.enclaves[0].progress).toBe(0);
    const ap = s.approvals.find((a) => a.kind === 'construction')!;
    expect(ap.irreversible).toBe(true);
    expect(decideOne(s, ap.id, true)).toBe(true);
    run(s, 2 * 1440);
    expect(s.enclaves[0].status).toBe('operational');
    expect(s.energy.roofsKwp).toBe(132);
  });
  it('flags overload when decisions pile up', () => {
    const s = createCity();
    for (let i = 0; i < 9; i++) commissionEnclave(s, 'MKT-01', i * 40, 196);
    expect(burnoutRisk(s)).toBe('overload');
  });
  it('never advances live items and survives save/load', () => {
    const s = createCity();
    ingestLive(s, [{ id: 'o/r#1', kind: 'code', title: 'Issue #1', pavilion: 'rd', status: 'backlog', assignee: null, source: 'live' }]);
    run(s, 1440);
    const live = s.work.find((w) => w.source === 'live')!;
    expect(live.status).toBe('backlog');
    expect(live.progress).toBe(0);
    const back = deserialize(serialize(s))!;
    expect(back.work.find((w) => w.id === 'o/r#1')).toBeTruthy();
    expect(deserialize('nope')).toBeNull();
  });
});

describe('GitHub LIVE adapter', () => {
  it('maps labels, keywords and states', () => {
    expect(pavilionFor({ number: 1, title: 'x', html_url: '', state: 'open', labels: [{ name: 'pavilion:legal' }] })).toBe('legal');
    expect(pavilionFor({ number: 1, title: 'Fix Stripe invoice export', html_url: '', state: 'open' })).toBe('finance');
    expect(pavilionFor({ number: 1, title: 'Something', html_url: '', state: 'open' })).toBe('rd');
    expect(statusFor({ number: 1, title: '', html_url: '', state: 'open', pull_request: { merged_at: null } })).toBe('review');
    expect(statusFor({ number: 1, title: '', html_url: '', state: 'closed', pull_request: { merged_at: '2026-01-01' } })).toBe('merged');
    expect(statusFor({ number: 1, title: '', html_url: '', state: 'open', assignees: [{}] })).toBe('in_progress');
    const items = toWorkItems('o/r', [{ number: 4, title: 'Landing SEO', html_url: 'u', state: 'open' }]);
    expect(items[0]).toMatchObject({ id: 'o/r#4', pavilion: 'marketing', source: 'live', status: 'backlog' });
  });
  it('rejects anything that is not owner/repo', () => {
    expect(parseRepo('Amdkn/madinat-aspace-solarpunk')).toBe('Amdkn/madinat-aspace-solarpunk');
    expect(parseRepo('../../evil')).toBeNull();
    expect(parseRepo('a/b?x=1')).toBeNull();
  });
});
