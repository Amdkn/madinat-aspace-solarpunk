// L0 — Canonical geometry of Madinat A'Space.
// Radii are carried over unchanged from madinat-aspace-solarpunk/src/world/worldLayout.ts (the Art Bible's
// "géométrie canonique") so that every image, GLB and runtime scene describes the same city.
// Angle convention: 0° = East (+x), 90° = North (-z). Pure data + pure functions: no three.js here.

export const RINGS = {
  dome: { r: 36.5, height: 22 },
  lagoon: { inner: 41.6, outer: 76.4, boatMin: 43.8, boatMax: 74.2 },
  bridges: { halfWidth: 4.35, anglesDeg: [0, 90, 180, 270] as const },
  pavilions: { inner: 84.4, outer: 112.4, center: 98.0, roofY: 10.74 },
  boulevard: { inner: 128.0, median: 133.5, outer: 139.0 },
  tram: { r: 143.2 },
  crown: { inner: 148.2, outer: 174.2, roofY: 5.95 },
  villas: { r: 196 },
  city: { r: 218 },
} as const;

export const LANDMARKS = {
  southGate: { x: 0, z: 158 },
  northGate: { x: 0, z: -158 },
  grandSouk: { x: 138, z: 138, rotY: -Math.PI * 0.75 },
  spawn: { x: 0, z: 184 },
  gong: { x: 14, z: 6 },
  ceoStation: { x: 0, z: -13.6 },
} as const;

export type Vec2 = { x: number; z: number };

export function polar(angleDeg: number, r: number): Vec2 {
  const a = (angleDeg * Math.PI) / 180;
  return { x: Math.cos(a) * r, z: -Math.sin(a) * r };
}

/** Angle in degrees [0, 360) of a ground point, same convention as polar(). */
export function angleOf(p: Vec2): number {
  const deg = (Math.atan2(-p.z, p.x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

export function radiusOf(p: Vec2): number {
  return Math.hypot(p.x, p.z);
}

export type Zone =
  | 'dome'
  | 'lagoon'
  | 'bridge'
  | 'pavilions'
  | 'garden'
  | 'boulevard'
  | 'tram'
  | 'crown'
  | 'periphery'
  | 'outside';

function onBridge(p: Vec2): boolean {
  const hw = RINGS.bridges.halfWidth;
  return Math.abs(p.x) <= hw || Math.abs(p.z) <= hw;
}

/** Which ring a ground point belongs to. Used by navigation, vehicles, radar and the Live Architect grid. */
export function zoneAt(p: Vec2): Zone {
  const r = radiusOf(p);
  if (r <= RINGS.dome.r) return 'dome';
  if (r < RINGS.lagoon.inner) return 'garden';
  if (r <= RINGS.lagoon.outer) return onBridge(p) ? 'bridge' : 'lagoon';
  if (r < RINGS.pavilions.inner) return 'garden';
  if (r <= RINGS.pavilions.outer) return 'pavilions';
  if (r < RINGS.boulevard.inner - 3) return 'garden';
  if (r <= RINGS.boulevard.outer + 2) return 'boulevard';
  if (r <= RINGS.tram.r + 2.5) return 'tram';
  if (r <= RINGS.crown.outer) return 'crown';
  if (r <= RINGS.city.r) return 'periphery';
  return 'outside';
}

/** Half-width (degrees) of the eight avenues that cut the outer crown (the two gates + six passages). */
export const CROWN_AVENUE_HALF_DEG = 6;

/** The crown is a ring of buildings: it can only be crossed along the avenues at multiples of 45°. */
export function crownPassable(p: Vec2): boolean {
  const a = angleOf(p) % 45;
  return Math.min(a, 45 - a) <= CROWN_AVENUE_HALF_DEG;
}

/** Can a pedestrian stand here? Water only on the four bridges; the crown only along its avenues. */
export function walkable(p: Vec2): boolean {
  const z = zoneAt(p);
  if (z === 'lagoon') return false;
  if (z === 'crown' && !crownPassable(p)) return false;
  return radiusOf(p) < RINGS.city.r + 40;
}

/** Can the hydrofoil glider be here? Only on lagoon water, between the docks. */
export function navigableWater(p: Vec2): boolean {
  const r = radiusOf(p);
  return r >= RINGS.lagoon.boatMin && r <= RINGS.lagoon.boatMax;
}

/** Index 0..7 of the pavilion sector containing an angle (sectors centred on 0°,45°,…). */
export function sectorOf(angleDeg: number): number {
  return Math.round((((angleDeg % 360) + 360) % 360) / 45) % 8;
}
