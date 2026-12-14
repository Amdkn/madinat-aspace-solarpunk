import { describe, expect, it } from 'vitest';
import { crownPassable, polar, walkable } from '../src/domain/layout';
import { LIBERTY_HQ, acceptRide, currentRide, updateRide } from '../src/domain/rides';
import { createCity, tick } from '../src/domain/sim';

describe('outer crown avenues', () => {
  it('blocks the crown except along the eight avenues', () => {
    expect(walkable(polar(20, 160))).toBe(false);
    expect(walkable(polar(90, 160))).toBe(true); // north gate
    expect(walkable(polar(315, 160))).toBe(true); // souk avenue
    expect(crownPassable(polar(46, 160))).toBe(true);
    expect(walkable(LIBERTY_HQ)).toBe(true);
  });
});

describe('Liberty Ride missions', () => {
  it('offers rides in service hours, then pickup and drop-off need the stopped supercar', () => {
    const s = createCity(5);
    tick(s, 5);
    const r = currentRide(s)!;
    expect(r.status).toBe('offered');
    expect(walkable(r.pickup)).toBe(true);
    expect(walkable(r.dropoff)).toBe(true);
    expect(acceptRide(s)).toBe(r);
    expect(updateRide(s, r.pickup, false, 0)).toBeNull(); // on foot: no
    expect(updateRide(s, r.pickup, true, 12)).toBeNull(); // too fast: no
    expect(updateRide(s, r.pickup, true, 1)).toContain('monte à bord');
    expect(r.status).toBe('on_board');
    const msg = updateRide(s, r.dropoff, true, 0)!;
    expect(msg).toContain('déposé');
    expect(r.status).toBe('done');
    expect(s.liberty!.done).toBe(1);
    expect(s.liberty!.faresSim).toBeCloseTo(r.fareSim);
    expect(s.journal.at(-1)!.source).toBe('sim');
  });
  it('late arrival halves the fare and stale offers expire', () => {
    const s = createCity(9);
    tick(s, 5);
    const r = acceptRide(s)!;
    updateRide(s, r.pickup, true, 0);
    s.minutes = r.deadline + 10;
    updateRide(s, r.dropoff, true, 0);
    expect(r.status).toBe('late');
    expect(s.liberty!.faresSim).toBeCloseTo(Math.round(r.fareSim * 50) / 100);
    for (let i = 0; i < 40; i++) tick(s, 5); // a new offer appears, then expires after 90 min
    expect(s.liberty!.expired).toBeGreaterThan(0);
  });
  it('no new rides at night', () => {
    const s = createCity();
    s.minutes = 23.5 * 60;
    s.rides = [];
    tick(s, 5);
    expect(s.rides.length).toBe(0);
  });
});
