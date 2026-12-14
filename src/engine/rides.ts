// L1 — Liberty Ride, the first client enclave you can *work for* with your own hands (Art Bible prompt 13).
// Open-world driving missions without violence: accept a ride, drive the solar supercar to the passenger,
// stop next to them, take them where they need to go before the deadline. Fares are SIMULATED (badge SIM);
// the real Liberty Ride ledger will come through a live adapter, never from this file.

import { LANDMARKS, RINGS, polar, type Vec2 } from './layout';
import type { CityState } from './sim';

export type RideKind = 'airport' | 'medical' | 'business' | 'home';

export interface Ride {
  id: string;
  kind: RideKind;
  passenger: string;
  pickup: Vec2;
  pickupLabel: string;
  dropoff: Vec2;
  dropoffLabel: string;
  /** Game minute by which the passenger must be dropped off. */
  deadline: number;
  fareSim: number;
  status: 'offered' | 'to_pickup' | 'on_board' | 'done' | 'late' | 'expired';
  offeredAt: number;
}

export interface LibertyLedger {
  done: number;
  late: number;
  expired: number;
  faresSim: number;
}

/** The Liberty Ride HQ plot in the periphery (west-south-west of the Souk, clear of gates and villas rows). */
export const LIBERTY_HQ = { angleDeg: 300, r: 204, ...polar(300, 204) };

const PLACES: { label: string; at: Vec2 }[] = [
  { label: 'Navette aéroport — Porte Nord', at: { x: 0, z: -170 } },
  { label: 'Clinique des Qanats (couronne est)', at: polar(15, 178) },
  { label: 'Grand Souk', at: { x: LANDMARKS.grandSouk.x - 14, z: LANDMARKS.grandSouk.z - 14 } },
  { label: 'Porte Royale Sud', at: { x: 9, z: 170 } },
  { label: 'Villas du nord-est', at: polar(40, RINGS.villas.r - 12) },
  { label: 'Villas de l’ouest', at: polar(190, RINGS.villas.r - 12) },
  { label: 'Place des Qanats (Harat al-Qanat)', at: polar(229.5, 197) },
  { label: 'Boulevard — arrêt Finance', at: polar(90, RINGS.boulevard.outer + 6) },
  { label: 'Boulevard — arrêt Forge', at: polar(180, RINGS.boulevard.outer + 6) },
];

const PASSENGERS = ['Mme Diallo', 'M. Haddad', 'Dr Okafor', 'Mme Benali', 'M. Traoré', 'Mme Nakamura', 'M. Rahman', 'Mme Costa'];

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Deterministic choice from the city's own RNG state, so rides replay with the seed. */
function pick<T>(s: CityState, list: T[]): T {
  s.rngState = (Math.imul(s.rngState ^ (s.rngState >>> 15), 2246822507) + 0x9e3779b9) | 0;
  return list[(s.rngState >>> 0) % list.length];
}

export function ensureRides(s: CityState): { rides: Ride[]; liberty: LibertyLedger } {
  s.rides ??= [];
  s.liberty ??= { done: 0, late: 0, expired: 0, faresSim: 0 };
  return { rides: s.rides, liberty: s.liberty };
}

/** Called by the main tick: keeps one offer open during service hours (6h–23h) and expires stale offers. */
export function stepRides(s: CityState): void {
  const { rides, liberty } = ensureRides(s);
  const hour = (s.minutes % 1440) / 60;
  for (const r of rides) {
    if (r.status === 'offered' && s.minutes - r.offeredAt > 90) {
      r.status = 'expired';
      liberty.expired += 1;
    }
  }
  const open = rides.some((r) => r.status === 'offered' || r.status === 'to_pickup' || r.status === 'on_board');
  if (!open && hour >= 6 && hour < 23) {
    const from = pick(s, PLACES);
    let to = pick(s, PLACES);
    if (to === from) to = PLACES[(PLACES.indexOf(from) + 3) % PLACES.length];
    const kind: RideKind = to.label.startsWith('Navette') ? 'airport' : to.label.startsWith('Clinique') ? 'medical' : to.label.startsWith('Boulevard') || to.label.includes('Souk') ? 'business' : 'home';
    const km = dist(from.at, to.at) / 1000;
    rides.push({
      id: `RIDE-${(s.counter += 1).toString(36).toUpperCase()}`,
      kind,
      passenger: pick(s, PASSENGERS),
      pickup: from.at,
      pickupLabel: from.label,
      dropoff: to.at,
      dropoffLabel: to.label,
      deadline: s.minutes + 25 + Math.round(dist(from.at, to.at) / 12),
      fareSim: Math.round((8 + km * 6 + (kind === 'airport' ? 12 : 0)) * 100) / 100,
      status: 'offered',
      offeredAt: s.minutes,
    });
  }
  if (rides.length > 30) rides.splice(0, rides.length - 30);
}

export function currentRide(s: CityState): Ride | null {
  return (s.rides ?? []).find((r) => r.status === 'to_pickup' || r.status === 'on_board') ?? (s.rides ?? []).find((r) => r.status === 'offered') ?? null;
}

export function acceptRide(s: CityState): Ride | null {
  const r = (s.rides ?? []).find((x) => x.status === 'offered');
  if (!r) return null;
  r.status = 'to_pickup';
  return r;
}

/**
 * Advance the active ride from the player's situation. Boarding and drop-off need the supercar, within 9 m,
 * almost stopped (< 3 m/s). Returns a message for the HUD and the journal when something happened.
 */
export function updateRide(s: CityState, player: Vec2, inSupercar: boolean, speed: number): string | null {
  const r = currentRide(s);
  if (!r || r.status === 'offered') return null;
  const { liberty } = ensureRides(s);
  const stopped = inSupercar && Math.abs(speed) < 3;
  if (r.status === 'to_pickup' && stopped && dist(player, r.pickup) < 9) {
    r.status = 'on_board';
    return `${r.passenger} monte à bord → ${r.dropoffLabel}.`;
  }
  if (r.status === 'on_board' && stopped && dist(player, r.dropoff) < 9) {
    const late = s.minutes > r.deadline;
    r.status = late ? 'late' : 'done';
    const fare = late ? Math.round(r.fareSim * 50) / 100 : r.fareSim;
    liberty.faresSim = Math.round((liberty.faresSim + fare) * 100) / 100;
    if (late) liberty.late += 1;
    else liberty.done += 1;
    const msg = `Liberty Ride : ${r.passenger} déposé(e) — ${r.dropoffLabel}${late ? ' (en retard, tarif réduit)' : ''}. Course ${fare.toFixed(2)} $ SIM.`;
    s.journal.push({ at: s.minutes, type: 'ride', text: msg, source: 'sim' });
    return msg;
  }
  return null;
}

/** Where the waypoint beam should stand, and what it means. */
export function rideTarget(r: Ride): { at: Vec2; label: string } {
  return r.status === 'on_board' ? { at: r.dropoff, label: r.dropoffLabel } : r.status === 'to_pickup' ? { at: r.pickup, label: `Prendre ${r.passenger} — ${r.pickupLabel}` } : { at: LIBERTY_HQ, label: 'Liberty Ride HQ' };
}
