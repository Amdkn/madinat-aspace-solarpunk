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

/** An oriented box on the ground: centre, half sizes, and rotation about Y (same sense as three.js rotation.y). */
export interface Obb {
  x: number;
  z: number;
  hw: number;
  hd: number;
  rot: number;
}

export function insideObb(p: Vec2, b: Obb, margin = 0.4): boolean {
  const dx = p.x - b.x;
  const dz = p.z - b.z;
  const c = Math.cos(b.rot);
  const s = Math.sin(b.rot);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) < b.hw + margin && Math.abs(lz) < b.hd + margin;
}

/** Villa angles in the periphery (clear of the gates, the Souk avenue and the Liberty Ride HQ). Shared with the renderer. */
export const VILLA_ANGLES: number[] = Array.from({ length: 28 }, (_, i) => i * (360 / 28) + 6).filter(
  (a) => !(Math.abs(a - 270) < 10 || Math.abs(a - 90) < 8 || Math.abs(a - 45) < 9 || Math.abs(a - 300) < 10 || (a > 203 && a < 247)),
);

const LIBERTY = polar(300, 204);

/** Solid buildings outside the rings: villas, the Liberty Ride HQ, the gate pylons. */
export const STATIC_OBSTACLES: Obb[] = [
  ...VILLA_ANGLES.map((a) => ({ ...polar(a, RINGS.villas.r), hw: 5, hd: 4, rot: (a * Math.PI) / 180 })),
  { ...LIBERTY, hw: 11, hd: 7, rot: Math.atan2(-LIBERTY.x, -LIBERTY.z) },
  ...[LANDMARKS.southGate, LANDMARKS.northGate].flatMap((g) => [-8, 8].map((dx) => ({ x: g.x + dx, z: g.z, hw: 1.5, hd: 2, rot: 0 }))),
  // The eight qanat fountains of the inner gardens.
  ...Array.from({ length: 8 }, (_, k) => ({ ...polar(k * 45 + 22.5, 120), hw: 2.6, hd: 2.6, rot: 0 })),
];

/** Can a pedestrian stand here? Water only on the bridges; the crown only along its avenues; never inside a building. */
export function walkable(p: Vec2, extra: Obb[] = []): boolean {
  const z = zoneAt(p);
  if (z === 'lagoon') return false;
  if (z === 'crown' && !crownPassable(p)) return false;
  for (const b of STATIC_OBSTACLES) if (insideObb(p, b)) return false;
  if (DISTRICT_LOTS && angleOf(p) > 200 && angleOf(p) < 250 && radiusOf(p) > 175) for (const b of DISTRICT_LOTS) if (insideObb(p, b, 0.25)) return false;
  for (const b of extra) if (insideObb(p, b)) return false;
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

/** Lots of the dense district (set by district.ts at load; kept here so walkable() stays one function). */
let DISTRICT_LOTS: Obb[] | null = null;
export function registerDistrictLots(lots: Obb[]): void {
  DISTRICT_LOTS = lots;
}
