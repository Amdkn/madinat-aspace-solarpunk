// L2 — Procedural city built from the canonical layout. Low-poly but readable, instanced wherever a mesh repeats,
// so it holds 50 fps on an integrated GPU (SPEC-001 performance target). No external asset is required:
// GLB from the Blender factory can later replace any of these builders one by one.

import * as THREE from 'three';
import { LANDMARKS, RINGS, VILLA_ANGLES, polar } from '../domain/layout';
import { PALETTE, PAVILIONS } from '../domain/ontology';

export interface CityHandles {
  root: THREE.Group;
  /** Materials whose emissive glow follows the night (windows, lamps, path lights). */
  nightMaterials: THREE.MeshStandardMaterial[];
  water: THREE.Mesh;
  gong: THREE.Object3D;
  dome: THREE.Object3D;
  desks: Map<string, THREE.Vector3[]>;
  lamps: Map<string, THREE.Mesh[]>;
}

const mat = (color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...opts });

export const MATERIALS = {
  limestone: mat(PALETTE.limestone),
  gold: mat(PALETTE.solarGold, { metalness: 0.7, roughness: 0.35 }),
  oak: mat(PALETTE.oak, { roughness: 0.7 }),
  olive: mat(PALETTE.olive),
  emerald: mat('#5f8f4e'),
  obsidian: mat(PALETTE.obsidian, { roughness: 0.5 }),
  glass: new THREE.MeshPhysicalMaterial({ color: PALETTE.glass, roughness: 0.05, transmission: 0, transparent: true, opacity: 0.28, metalness: 0.1 }),
  solar: mat('#1b2f4a', { metalness: 0.4, roughness: 0.3 }),
  road: mat('#6f747a', { roughness: 0.95 }),
  path: mat('#d9cfb4'),
  water: mat(PALETTE.qanat, { roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.92 }),
};

function ring(inner: number, outer: number, y: number, material: THREE.Material, segments = 128): THREE.Mesh {
  const g = new THREE.RingGeometry(inner, outer, segments, 1);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, material);
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}

/** A vertical curved wall (cylinder slice) between angles a0..a1 (degrees, canonical convention). */
function arcWall(r: number, h: number, a0: number, a1: number, material: THREE.Material, y = 0): THREE.Mesh {
  // three's cylinder theta starts at +z and turns towards +x; convert from our convention (0°=+x, 90°=-z).
  const thetaStart = ((90 + a0) * Math.PI) / 180;
  const g = new THREE.CylinderGeometry(r, r, h, Math.max(8, Math.round((a1 - a0) / 3)), 1, true, thetaStart, ((a1 - a0) * Math.PI) / 180);
  const m = new THREE.Mesh(g, material);
  m.position.y = y + h / 2;
  return m;
}

function instanced(geo: THREE.BufferGeometry, material: THREE.Material, matrices: THREE.Matrix4[], shadows = true): THREE.InstancedMesh {
  const im = new THREE.InstancedMesh(geo, material, matrices.length);
  matrices.forEach((m, i) => im.setMatrixAt(i, m));
  im.castShadow = shadows;
  im.receiveShadow = true;
  return im;
}

const tmp = new THREE.Object3D();
function at(x: number, y: number, z: number, ry = 0, s = 1): THREE.Matrix4 {
  tmp.position.set(x, y, z);
  tmp.rotation.set(0, ry, 0);
  tmp.scale.setScalar(s);
  tmp.updateMatrix();
  return tmp.matrix.clone();
}

export function buildCity(): CityHandles {
  const root = new THREE.Group();
  const nightMaterials: THREE.MeshStandardMaterial[] = [];
  const desks = new Map<string, THREE.Vector3[]>();
  const lamps = new Map<string, THREE.Mesh[]>();

  // Ground: olive orchards outside, gardens inside.
  const ground = new THREE.Mesh(new THREE.CircleGeometry(520, 96).rotateX(-Math.PI / 2), mat('#a9a472'));
  ground.receiveShadow = true;
  root.add(ground);
  root.add(ring(0, RINGS.city.r, 0.02, MATERIALS.emerald));
  root.add(ring(RINGS.pavilions.outer, RINGS.boulevard.inner - 3, 0.04, MATERIALS.path));

  // Ring 0 — Bayt al-Hikma.
  const dome = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(RINGS.dome.r, RINGS.dome.r + 1.5, 1, 64), MATERIALS.limestone);
  plinth.position.y = 0.5;
  plinth.receiveShadow = true;
  dome.add(plinth);
  const piers: THREE.Matrix4[] = [];
  for (let i = 0; i < 24; i++) {
    const p = polar(i * 15 + 7.5, 33.6);
    piers.push(at(p.x, 5.5, p.z));
  }
  dome.add(instanced(new THREE.BoxGeometry(1.6, 9, 1.6), MATERIALS.limestone, piers));
  const shell = new THREE.Mesh(new THREE.SphereGeometry(RINGS.dome.r - 2, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), MATERIALS.glass);
  shell.position.y = 10;
  dome.add(shell);
  const lattice = new THREE.Mesh(new THREE.SphereGeometry(RINGS.dome.r - 1.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: PALETTE.solarGold, wireframe: true, metalness: 0.8, roughness: 0.3 }));
  lattice.position.y = 10;
  dome.add(lattice);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(5.65, 40).rotateX(-Math.PI / 2), MATERIALS.water);
  pool.position.y = 1.02;
  dome.add(pool);
  // S0 observatory platform + holographic city.
  const s0 = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 0.4, 40), MATERIALS.oak);
  s0.position.set(0, 8.65, 0);
  dome.add(s0);
  const holo = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.08, 8, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7fe3d6', transparent: true, opacity: 0.7 }));
  holo.position.set(0, 10, 0);
  holo.name = 'holo';
  dome.add(holo);
  // Golden Gong.
  const gong = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.15, 40).rotateZ(Math.PI / 2), MATERIALS.gold);
  disc.position.y = 2.6;
  const frame = new THREE.Mesh(new THREE.TorusGeometry(2, 0.12, 8, 40, Math.PI).rotateY(Math.PI / 2), MATERIALS.oak);
  frame.position.y = 2.6;
  gong.add(disc, frame);
  gong.position.set(LANDMARKS.gong.x, 1, LANDMARKS.gong.z);
  dome.add(gong);
  // CEO station.
  const ceoDesk = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 1), MATERIALS.oak);
  ceoDesk.position.set(LANDMARKS.ceoStation.x, 1.45, LANDMARKS.ceoStation.z);
  dome.add(ceoDesk);
  root.add(dome);

  // Ring 1 — lagoon, walls, four cardinal bridges.
  const water = ring(RINGS.lagoon.inner, RINGS.lagoon.outer, 0.1, MATERIALS.water, 160);
  root.add(water);
  root.add(ring(RINGS.lagoon.inner - 0.9, RINGS.lagoon.inner, 0.35, MATERIALS.limestone));
  root.add(ring(RINGS.lagoon.outer, RINGS.lagoon.outer + 0.9, 0.35, MATERIALS.limestone));
  const bridgeLen = RINGS.lagoon.outer - RINGS.lagoon.inner + 4;
  for (const a of [0, 90, 180, 270]) {
    const mid = polar(a, (RINGS.lagoon.inner + RINGS.lagoon.outer) / 2);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(bridgeLen, 0.8, RINGS.bridges.halfWidth * 2), MATERIALS.limestone);
    deck.position.set(mid.x, 0.25, mid.z);
    deck.rotation.y = (a * Math.PI) / 180;
    deck.castShadow = deck.receiveShadow = true;
    root.add(deck);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(bridgeLen, 0.9, 0.35), MATERIALS.gold);
      rail.position.set(0, 0.85, side * RINGS.bridges.halfWidth);
      deck.add(rail);
    }
  }

  // Ring 2 — the eight pavilions: one continuous glass ring split into departments.
  const { inner, outer, roofY } = RINGS.pavilions;
  root.add(ring(inner, outer, 0.08, MATERIALS.oak));
  for (const p of PAVILIONS) {
    const a0 = p.angleDeg - 20;
    const a1 = p.angleDeg + 20;
    const accent = mat(p.color, { emissive: new THREE.Color(p.color), emissiveIntensity: 0.15 });
    nightMaterials.push(accent);
    root.add(arcWall(inner, roofY, a0, a1, MATERIALS.glass));
    root.add(arcWall(outer, roofY, a0, a1, MATERIALS.glass));
    const band = arcWall(outer + 0.05, 0.6, a0, a1, accent, roofY - 1.2);
    root.add(band);
    // Desks, terminals and status lamps (the Agent Office floor, rebuilt as a sector of the ring).
    const positions: THREE.Vector3[] = [];
    const lampMeshes: THREE.Mesh[] = [];
    for (let d = 0; d < 6; d++) {
      const ang = p.angleDeg - 12 + d * 4.8;
      const pos = polar(ang, d === 0 ? 92 : d === 5 ? 106 : 99);
      positions.push(new THREE.Vector3(pos.x, 0, pos.z));
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 0.9), MATERIALS.oak);
      desk.position.set(pos.x, 0.5, pos.z);
      desk.rotation.y = (ang * Math.PI) / 180 + Math.PI / 2;
      desk.castShadow = true;
      const screen = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.06), mat('#0e1720', { emissive: new THREE.Color(p.color), emissiveIntensity: 0.35 }));
      screen.position.set(0, 0.8, -0.3);
      desk.add(screen);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: '#888' }));
      lamp.position.set(0.75, 0.75, -0.3);
      desk.add(lamp);
      lampMeshes.push(lamp);
      root.add(desk);
    }
    desks.set(p.id, positions);
    lamps.set(p.id, lampMeshes);
    // Kanban wall.
    const kp = polar(p.angleDeg + 15, 98);
    const kanban = new THREE.Mesh(new THREE.BoxGeometry(5, 2.6, 0.2), mat('#f4efe3'));
    kanban.position.set(kp.x, 1.8, kp.z);
    kanban.rotation.y = ((p.angleDeg + 15) * Math.PI) / 180;
    root.add(kanban);
  }
  // Separation walls between departments and the solar roof.
  for (let i = 0; i < 8; i++) {
    const a = i * 45 + 22.5;
    const m = polar(a, RINGS.pavilions.center);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(outer - inner, roofY, 0.6), MATERIALS.limestone);
    wall.position.set(m.x, roofY / 2, m.z);
    wall.rotation.y = (a * Math.PI) / 180;
    wall.castShadow = true;
    root.add(wall);
  }
  const roof = ring(inner - 1, outer + 1, roofY, MATERIALS.limestone, 128);
  roof.castShadow = true;
  (roof.material as THREE.Material).side = THREE.DoubleSide;
  root.add(roof);
  const panels: THREE.Matrix4[] = [];
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * 360;
    for (const r of [90, 98, 106]) {
      const p = polar(a, r);
      tmp.position.set(p.x, roofY + 0.25, p.z);
      tmp.rotation.set(-0.25, (a * Math.PI) / 180 + Math.PI / 2, 0);
      tmp.scale.setScalar(1);
      tmp.updateMatrix();
      panels.push(tmp.matrix.clone());
    }
  }
  root.add(instanced(new THREE.BoxGeometry(2.6, 0.08, 1.6), MATERIALS.solar, panels, false));

  // Ring 3 — solar boulevard, median, tram track.
  root.add(ring(RINGS.boulevard.inner - 3, RINGS.boulevard.outer + 2, 0.05, MATERIALS.road));
  root.add(ring(RINGS.boulevard.median - 1, RINGS.boulevard.median + 1, 0.12, MATERIALS.emerald));
  root.add(ring(RINGS.tram.r - 1.2, RINGS.tram.r + 1.2, 0.07, MATERIALS.obsidian));
  root.add(ring(RINGS.tram.r - 0.8, RINGS.tram.r - 0.65, 0.1, MATERIALS.gold));
  root.add(ring(RINGS.tram.r + 0.65, RINGS.tram.r + 0.8, 0.1, MATERIALS.gold));

  // Ring 4 — outer crown with botanical roofs, cut by the two gates.
  const crownGlow = mat('#ffd9a0', { emissive: new THREE.Color('#ffcf88'), emissiveIntensity: 0 });
  nightMaterials.push(crownGlow);
  const crownBlocks: THREE.Matrix4[] = [];
  const roofGardens: THREE.Matrix4[] = [];
  const windows: THREE.Matrix4[] = [];
  for (let i = 0; i < 48; i++) {
    const a = i * 7.5 + 3.75;
    if (Math.min(a % 45, 45 - (a % 45)) < 5) continue; // eight avenues through the crown
    const p = polar(a, (RINGS.crown.inner + RINGS.crown.outer) / 2);
    const h = 5 + ((i * 7) % 4);
    tmp.position.set(p.x, h / 2, p.z);
    tmp.rotation.set(0, (a * Math.PI) / 180, 0);
    tmp.scale.set(RINGS.crown.outer - RINGS.crown.inner - 4, h, 15);
    tmp.updateMatrix();
    crownBlocks.push(tmp.matrix.clone());
    tmp.position.y = h + 0.3;
    tmp.scale.set(RINGS.crown.outer - RINGS.crown.inner - 5, 0.6, 14);
    tmp.updateMatrix();
    roofGardens.push(tmp.matrix.clone());
    const w = polar(a, RINGS.crown.inner + 1.9);
    tmp.position.set(w.x, h / 2, w.z);
    tmp.scale.set(0.2, h * 0.5, 12);
    tmp.updateMatrix();
    windows.push(tmp.matrix.clone());
  }
  const unit = new THREE.BoxGeometry(1, 1, 1);
  root.add(instanced(unit, MATERIALS.limestone, crownBlocks));
  root.add(instanced(unit, MATERIALS.olive, roofGardens));
  root.add(instanced(unit, crownGlow, windows, false));

  // Gates (south = Royal Gate, north) — monumental arches.
  for (const g of [LANDMARKS.southGate, LANDMARKS.northGate]) {
    const gate = new THREE.Group();
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(3, 16, 4), MATERIALS.limestone);
      pylon.position.set(side * 8, 8, 0);
      pylon.castShadow = true;
      gate.add(pylon);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(8, 1.1, 10, 32, Math.PI), MATERIALS.gold);
    arch.position.y = 15;
    gate.add(arch);
    gate.position.set(g.x, 0, g.z);
    root.add(gate);
  }
  const avenue = new THREE.Mesh(new THREE.PlaneGeometry(6, RINGS.villas.r - RINGS.pavilions.outer).rotateX(-Math.PI / 2), MATERIALS.gold);
  avenue.position.set(0, 0.09, (RINGS.villas.r + RINGS.pavilions.outer) / 2);
  root.add(avenue);

  // Grand Souk (south-east) — six stalls under a solar canopy, one per BD01 offer.
  const souk = new THREE.Group();
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(25.6, 0.4, 14.6), MATERIALS.solar);
  canopy.position.y = 7;
  souk.add(canopy);
  for (let i = 0; i < 6; i++) {
    const stall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 2.2), MATERIALS.oak);
    stall.position.set(-9 + i * 3.6, 1.3, 0);
    stall.castShadow = true;
    souk.add(stall);
  }
  for (const x of [-12, 12]) for (const z of [-6.8, 6.8]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 7, 12), MATERIALS.limestone);
    col.position.set(x, 3.5, z);
    souk.add(col);
  }
  souk.position.set(LANDMARKS.grandSouk.x, 0, LANDMARKS.grandSouk.z);
  souk.rotation.y = LANDMARKS.grandSouk.rotY;
  root.add(souk);

  // Periphery — villas and olive orchards; inner gardens — palms.
  const villas: THREE.Matrix4[] = [];
  for (const a of VILLA_ANGLES) {
    const p = polar(a, RINGS.villas.r);
    villas.push(at(p.x, 2.5, p.z, (a * Math.PI) / 180));
  }
  root.add(instanced(new THREE.BoxGeometry(10, 5, 8), MATERIALS.limestone, villas));
  const trunks: THREE.Matrix4[] = [];
  const crowns: THREE.Matrix4[] = [];
  const addTree = (x: number, z: number, s: number) => {
    trunks.push(at(x, 1.5 * s, z, 0, s));
    crowns.push(at(x, 3.6 * s, z, 0, s));
  };
  for (let i = 0; i < 64; i++) {
    const p = polar(i * 5.625 + 2.8, RINGS.boulevard.median);
    addTree(p.x, p.z, 0.9);
  }
  for (let i = 0; i < 40; i++) {
    const p = polar(i * 9 + 4.5, 80.5);
    addTree(p.x, p.z, 0.8);
  }
  for (let k = 0; k < 180; k++) {
    const a = (k * 137.5) % 360;
    const r = 205 + ((k * 53) % 70);
    const p = polar(a, r);
    if (Math.abs(p.x) < 8 && p.z > 0) continue;
    if (Math.hypot(p.x - 102, p.z - 177) < 20) continue; // Liberty Ride HQ plot
    addTree(p.x, p.z, 0.7 + ((k * 31) % 5) / 10);
  }
  root.add(instanced(new THREE.CylinderGeometry(0.18, 0.28, 3, 6), MATERIALS.oak, trunks));
  root.add(instanced(new THREE.IcosahedronGeometry(1.7, 0), MATERIALS.olive, crowns));

  // Solar street lights along the boulevard: glow at night.
  const lampGlow = mat('#fff1cc', { emissive: new THREE.Color('#ffd27a'), emissiveIntensity: 0 });
  nightMaterials.push(lampGlow);
  const poles: THREE.Matrix4[] = [];
  const heads: THREE.Matrix4[] = [];
  for (let i = 0; i < 72; i++) {
    for (const r of [RINGS.boulevard.inner - 2.5, RINGS.boulevard.outer + 1.5]) {
      const p = polar(i * 5, r);
      poles.push(at(p.x, 2.5, p.z));
      heads.push(at(p.x, 5.1, p.z));
    }
  }
  root.add(instanced(new THREE.CylinderGeometry(0.08, 0.1, 5, 6), MATERIALS.obsidian, poles, false));
  root.add(instanced(new THREE.SphereGeometry(0.3, 8, 6), lampGlow, heads, false));

  // Windcatcher towers (badgir) on every other crown block, and eight qanat fountains in the inner gardens.
  const towers: THREE.Matrix4[] = [];
  const caps: THREE.Matrix4[] = [];
  for (let i = 0; i < 48; i += 2) {
    const a = i * 7.5 + 3.75;
    if (Math.min(a % 45, 45 - (a % 45)) < 5) continue;
    const p = polar(a, RINGS.crown.outer - 4);
    const h = 5 + ((i * 7) % 4);
    towers.push(at(p.x, h + 2.2, p.z, (a * Math.PI) / 180));
    caps.push(at(p.x, h + 4.6, p.z, (a * Math.PI) / 180));
  }
  root.add(instanced(new THREE.BoxGeometry(1.8, 4.4, 1.8), MATERIALS.limestone, towers));
  root.add(instanced(new THREE.BoxGeometry(2.2, 0.5, 2.2), MATERIALS.gold, caps));
  const fountainGlow = mat('#7fd6d0', { emissive: new THREE.Color('#5fd0c8'), emissiveIntensity: 0, transparent: true, opacity: 0.9, roughness: 0.1 });
  nightMaterials.push(fountainGlow);
  const basins: THREE.Matrix4[] = [];
  const pools: THREE.Matrix4[] = [];
  const jets: THREE.Matrix4[] = [];
  for (let k = 0; k < 8; k++) {
    const p = polar(k * 45 + 22.5, 120);
    basins.push(at(p.x, 0.35, p.z));
    pools.push(at(p.x, 0.72, p.z));
    jets.push(at(p.x, 1.4, p.z));
  }
  root.add(instanced(new THREE.CylinderGeometry(2.6, 2.9, 0.7, 8), MATERIALS.limestone, basins));
  root.add(instanced(new THREE.CylinderGeometry(2.3, 2.3, 0.08, 8), fountainGlow, pools, false));
  root.add(instanced(new THREE.ConeGeometry(0.35, 1.5, 8), fountainGlow, jets, false));

  return { root, nightMaterials, water, gong, dome, desks, lamps };
}
