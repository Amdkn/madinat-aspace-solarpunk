// L2 — Immersion engine: third-person avatar A0 and the five ways to move through Madinat
// (on foot, solar supercar, lagoon hydrofoil, eVTOL, circular tram) plus the solar parachute.
// Rules come from the domain layout: pedestrians cross water only on bridges, the glider stays on the lagoon,
// cars stay out of the dome and the glass pavilions.

import * as THREE from 'three';
import { LANDMARKS, RINGS, navigableWater, polar, radiusOf, walkable, zoneAt, type Obb, type Vec2 } from '../domain/layout';
import { VEHICLES, type VehicleKind } from '../domain/ontology';
import { MATERIALS } from './city';

export interface Input {
  keys: Set<string>;
  yaw: number;
  pitch: number;
  zoom: number;
}

interface Vehicle {
  kind: Exclude<VehicleKind, 'foot' | 'parachute' | 'tram'>;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  heading: number;
  speed: number;
  home: THREE.Vector3;
}

function groundY(p: Vec2): number {
  const r = radiusOf(p);
  if (r <= RINGS.dome.r) return 1;
  if (zoneAt(p) === 'bridge') return 0.6;
  return 0;
}

/** A0 Amadeus (Art Bible prompt 16): ivory tailored jacket, solar-gold shoulders and collar, navy trousers,
 *  black shoes, wrist interface. Limbs hang from pivots so the walk cycle can swing them. */
function buildAvatar(): THREE.Group {
  const g = new THREE.Group();
  const jacket = new THREE.MeshStandardMaterial({ color: '#f4f0e6', roughness: 0.55 });
  const navy = new THREE.MeshStandardMaterial({ color: '#1f2a44', roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: '#4a2e1f', roughness: 0.6 });
  const shoe = new THREE.MeshStandardMaterial({ color: '#111418', roughness: 0.4 });
  const hair = new THREE.MeshStandardMaterial({ color: '#0d0b0a', roughness: 0.9 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.5, 4, 12), jacket);
  torso.position.y = 1.28;
  torso.scale.set(1.1, 1, 0.75);
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.3), navy);
  hips.position.y = 0.92;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.12, 10), skin);
  neck.position.y = 1.66;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), skin);
  head.scale.set(0.92, 1.12, 1);
  head.position.y = 1.83;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.152, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), hair);
  cap.scale.set(0.93, 1.1, 1.02);
  cap.position.y = 1.85;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 20).rotateX(Math.PI / 2), MATERIALS.gold);
  collar.position.y = 1.6;
  g.add(torso, hips, neck, head, cap, collar);
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.2), MATERIALS.gold);
    shoulder.position.set(side * 0.3, 1.57, 0);
    g.add(shoulder);
    // Arm pivot at the shoulder.
    const arm = new THREE.Group();
    arm.position.set(side * 0.34, 1.52, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.42, 4, 8), jacket);
    upper.position.y = -0.27;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), skin);
    hand.position.y = -0.56;
    arm.add(upper, hand);
    if (side === -1) {
      const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.1), new THREE.MeshStandardMaterial({ color: '#0e1720', emissive: '#7fe3d6', emissiveIntensity: 0.8 }));
      wrist.position.y = -0.47;
      arm.add(wrist);
    }
    arm.name = side === -1 ? 'armL' : 'armR';
    // Leg pivot at the hip.
    const leg = new THREE.Group();
    leg.position.set(side * 0.12, 0.9, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.68, 4, 8), navy);
    thigh.position.y = -0.42;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.27), shoe);
    foot.position.set(0, -0.86, 0.05);
    leg.add(thigh, foot);
    leg.name = side === -1 ? 'legL' : 'legR';
    g.add(arm, leg);
  }
  g.traverse((o) => (o.castShadow = true));
  return g;
}

function buildVehicle(kind: Vehicle['kind']): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: VEHICLES[kind].color, metalness: 0.6, roughness: 0.3 });
  if (kind === 'supercar') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.6, 4.6), body);
    b.position.y = 0.55;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 2), MATERIALS.glass);
    cab.position.set(0, 1.05, -0.2);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.1, 4.62), MATERIALS.gold);
    stripe.position.y = 0.6;
    g.add(b, cab, stripe);
    for (const x of [-1, 1]) for (const z of [-1.5, 1.5]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14).rotateZ(Math.PI / 2), MATERIALS.obsidian);
      w.position.set(x * 1.05, 0.38, z);
      g.add(w);
    }
  } else if (kind === 'glider') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 5), body);
    hull.position.y = 0.9;
    const foil = new THREE.Mesh(new THREE.BoxGeometry(3, 0.06, 0.6), MATERIALS.gold);
    foil.position.set(0, 0.2, 1.2);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.1), MATERIALS.gold);
    strut.position.set(0, 0.55, 1.2);
    g.add(hull, foil, strut);
  } else {
    const cabin = new THREE.Mesh(new THREE.SphereGeometry(1.3, 20, 14), body);
    cabin.scale.set(1, 0.8, 1.6);
    cabin.position.y = 1.3;
    const glass = new THREE.Mesh(new THREE.SphereGeometry(1.32, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2.4), MATERIALS.glass);
    glass.scale.set(1, 0.8, 1.6);
    glass.position.y = 1.35;
    g.add(cabin, glass);
    for (const [x, z] of [[-2.2, -1.8], [2.2, -1.8], [-2.2, 1.8], [2.2, 1.8]]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x), 0.12, 0.12), MATERIALS.gold);
      arm.position.set(x / 2, 1.5, z);
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.05, 20), new THREE.MeshStandardMaterial({ color: '#cfd8dc', transparent: true, opacity: 0.55 }));
      rotor.position.set(x, 1.65, z);
      rotor.name = 'rotor';
      g.add(arm, rotor);
    }
  }
  g.traverse((o) => (o.castShadow = true));
  return g;
}

export class Player {
  readonly avatar = buildAvatar();
  readonly chute: THREE.Mesh;
  readonly pos = new THREE.Vector3(LANDMARKS.spawn.x, 0, LANDMARKS.spawn.z);
  private vy = 0;
  heading = Math.PI;
  mode: VehicleKind = 'foot';
  vehicles: Vehicle[] = [];
  private current: Vehicle | null = null;
  /** Inside a portal world: walk freely within this radius instead of the city's zone rules. */
  portalBound: number | null = null;
  /** Buildings that appear during play (enclaves), set by the composition root each frame. */
  obstacles: Obb[] = [];

  /** Speed of the vehicle being driven (m/s), 0 on foot. */
  get speed(): number {
    return this.current?.speed ?? 0;
  }
  readonly group = new THREE.Group();
  private walkPhase = 0;
  private stride = 0;

  constructor() {
    const car = this.spawnVehicle('supercar', new THREE.Vector3(3.2, 0, 178), Math.PI);
    void car;
    const dock = polar(262, (RINGS.lagoon.boatMin + RINGS.lagoon.boatMax) / 2);
    this.spawnVehicle('glider', new THREE.Vector3(dock.x, 0.15, dock.z), Math.PI / 2);
    this.spawnVehicle('evtol', new THREE.Vector3(-14, 0, 176), Math.PI);
    this.chute = new THREE.Mesh(
      new THREE.SphereGeometry(4, 24, 8, 0, Math.PI * 2, 0, Math.PI / 3),
      new THREE.MeshStandardMaterial({ color: '#f4efe3', side: THREE.DoubleSide, roughness: 0.8, emissive: '#c9a34e', emissiveIntensity: 0.08 }),
    );
    this.chute.position.y = 6;
    this.chute.visible = false;
    this.avatar.add(this.chute);
    this.group.add(this.avatar);
  }

  private spawnVehicle(kind: Vehicle['kind'], pos: THREE.Vector3, heading: number): Vehicle {
    const v: Vehicle = { kind, mesh: buildVehicle(kind), pos: pos.clone(), heading, speed: 0, home: pos.clone() };
    v.mesh.position.copy(pos);
    v.mesh.rotation.y = heading;
    this.group.add(v.mesh);
    this.vehicles.push(v);
    return v;
  }

  /** Closest vehicle within reach, for the contextual "F" hint. */
  nearestVehicle(): Vehicle | null {
    let best: Vehicle | null = null;
    let bd = 6;
    for (const v of this.vehicles) {
      const d = v.pos.distanceTo(this.pos);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  /** F key: enter/exit vehicles, board the tram, or jump with the solar parachute from the eVTOL. */
  toggleVehicle(tramPos: THREE.Vector3): string | null {
    if (this.mode === 'parachute') return null;
    if (this.mode === 'tram') {
      this.mode = 'foot';
      const out = polar(((Math.atan2(-this.pos.z, this.pos.x) * 180) / Math.PI), RINGS.tram.r + 5);
      this.pos.set(out.x, 0, out.z);
      return 'Descendu du tram.';
    }
    if (this.current) {
      const v = this.current;
      if (v.kind === 'evtol' && v.pos.y > 30) {
        this.current = null;
        this.mode = 'parachute';
        this.pos.copy(v.pos).add(new THREE.Vector3(0, -2, 0));
        this.vy = -2;
        this.chute.visible = true;
        v.pos.copy(v.home);
        v.speed = 0;
        return 'Saut ! Parachute solaire déployé — l’eVTOL rentre seul à sa base.';
      }
      if (v.kind === 'evtol' && v.pos.y > 2) return 'Posez l’eVTOL (C) ou montez au-dessus de 30 m pour sauter.';
      this.current = null;
      this.mode = 'foot';
      const side = new THREE.Vector3(Math.cos(v.heading), 0, -Math.sin(v.heading)).multiplyScalar(2.6);
      const exit = v.pos.clone().add(side);
      if (v.kind === 'glider') {
        // Step off onto the nearest bridge or shore.
        const a = (Math.atan2(-v.pos.z, v.pos.x) * 180) / Math.PI;
        const shore = polar(a, RINGS.lagoon.outer + 3);
        exit.set(shore.x, 0, shore.z);
      }
      this.pos.copy(exit);
      this.pos.y = groundY(exit);
      v.speed = 0;
      return `Vous quittez ${VEHICLES[v.kind].label}.`;
    }
    if (tramPos.distanceTo(this.pos) < 9) {
      this.mode = 'tram';
      return 'À bord du tram solaire (F pour descendre).';
    }
    const v = this.nearestVehicle();
    if (!v) return null;
    this.current = v;
    this.mode = v.kind;
    return `${VEHICLES[v.kind].label} — ${v.kind === 'evtol' ? 'Espace monter · C descendre · F sauter (> 30 m)' : 'ZQSD/WASD pour piloter'}.`;
  }

  update(input: Input, dt: number, tramPos: THREE.Vector3, tramAngle: number): void {
    const k = input.keys;
    const fwd = (k.has('KeyW') || k.has('KeyZ') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const side = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('KeyQ') || k.has('ArrowLeft') ? 1 : 0);

    if (this.mode === 'foot' || this.mode === 'parachute') {
      const speed = this.mode === 'parachute' ? 9 : k.has('ShiftLeft') ? 9 : 4.5;
      const dir = new THREE.Vector3(side, 0, -fwd);
      if (dir.lengthSq() > 0) {
        dir.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), input.yaw);
        const next = { x: this.pos.x + dir.x * speed * dt, z: this.pos.z + dir.z * speed * dt };
        const allowed = this.portalBound !== null ? Math.hypot(next.x, next.z) < this.portalBound : walkable(next, this.obstacles);
        if (this.mode === 'parachute' || allowed) {
          this.pos.x = next.x;
          this.pos.z = next.z;
        }
        this.heading = Math.atan2(dir.x, dir.z);
        if (allowed) this.walkPhase += speed * dt * 2.1;
      }
      const gy = this.portalBound !== null ? 0 : groundY(this.pos);
      if (this.mode === 'parachute') {
        this.vy = Math.max(-6, this.vy - 4 * dt);
        this.pos.y += this.vy * dt;
        if (this.pos.y <= gy) {
          this.mode = 'foot';
          this.chute.visible = false;
          if (!walkable(this.pos)) {
            // Landed in the lagoon: swim to the nearest shore (no death, no penalty — it's a peaceful city).
            const a = (Math.atan2(-this.pos.z, this.pos.x) * 180) / Math.PI;
            const shore = polar(a, RINGS.lagoon.outer + 3);
            this.pos.set(shore.x, 0, shore.z);
          }
        }
      } else {
        if (k.has('Space') && this.pos.y <= gy + 0.01) this.vy = 5.5;
        this.vy -= 18 * dt;
        this.pos.y = Math.max(gy, this.pos.y + this.vy * dt);
        if (this.pos.y <= gy) this.vy = 0;
      }
      this.avatar.position.copy(this.pos);
      this.avatar.rotation.y = this.heading;
      this.avatar.visible = true;
      this.animateLimbs(dir.lengthSq() > 0 && this.mode === 'foot', speed, dt);
    } else if (this.mode === 'tram') {
      this.pos.copy(tramPos).add(new THREE.Vector3(0, 1.2, 0));
      this.heading = tramAngle + Math.PI;
      this.avatar.position.copy(this.pos);
      this.avatar.visible = true;
    } else if (this.current) {
      this.driveVehicle(this.current, fwd, side, k, dt);
      this.pos.copy(this.current.pos);
      this.avatar.visible = false;
    }
    for (const v of this.vehicles) {
      v.mesh.position.copy(v.pos);
      v.mesh.rotation.y = v.heading;
      if (v.kind === 'evtol') v.mesh.children.forEach((c) => c.name === 'rotor' && (c.rotation.y += dt * (v === this.current ? 40 : 2)));
    }
  }

  /** Walk/run cycle: legs and arms swing in opposition; the parachute pose lifts the arms to the risers. */
  private animateLimbs(moving: boolean, speed: number, dt: number): void {
    this.stride += ((moving ? Math.min(1, speed / 6) : 0) - this.stride) * Math.min(1, dt * 10);
    const swing = Math.sin(this.walkPhase) * 0.75 * this.stride;
    const get = (n: string) => this.avatar.getObjectByName(n)!;
    get('legL').rotation.x = swing;
    get('legR').rotation.x = -swing;
    const chute = this.mode === 'parachute';
    get('armL').rotation.x = chute ? Math.PI * 0.85 : -swing * 0.8;
    get('armR').rotation.x = chute ? Math.PI * 0.85 : swing * 0.8;
    get('armL').rotation.z = chute ? 0.35 : 0.05;
    get('armR').rotation.z = chute ? -0.35 : -0.05;
  }

  private driveVehicle(v: Vehicle, fwd: number, side: number, k: Set<string>, dt: number): void {
    const max = VEHICLES[v.kind].maxSpeed * (k.has('ShiftLeft') ? 1.3 : 1);
    v.speed += fwd * (v.kind === 'supercar' ? 16 : 10) * dt;
    v.speed *= Math.pow(fwd === 0 ? 0.55 : 0.95, dt);
    v.speed = THREE.MathUtils.clamp(v.speed, -max * 0.35, max);
    const steer = v.kind === 'evtol' ? 1.6 : 2.2 * Math.min(1, Math.abs(v.speed) / 6);
    v.heading -= side * steer * dt * (v.speed >= 0 || v.kind === 'evtol' ? 1 : -1);
    const dx = Math.sin(v.heading) * v.speed * dt;
    const dz = Math.cos(v.heading) * v.speed * dt;
    const next = { x: v.pos.x + dx, z: v.pos.z + dz };
    if (v.kind === 'evtol') {
      if (k.has('Space')) v.pos.y += 12 * dt;
      if (k.has('KeyC')) v.pos.y -= 12 * dt;
      v.pos.y = THREE.MathUtils.clamp(v.pos.y, groundY(v.pos), 240);
      if (v.pos.y < 1.5 && Math.abs(v.speed) > 1) v.speed *= 0.9;
      v.pos.x = next.x;
      v.pos.z = next.z;
      return;
    }
    const ok =
      v.kind === 'glider'
        ? navigableWater(next)
        : walkable(next, this.obstacles) && !['dome', 'pavilions', 'bridge'].includes(zoneAt(next)) && radiusOf(next) < RINGS.city.r + 120;
    if (ok) {
      v.pos.x = next.x;
      v.pos.z = next.z;
    } else {
      v.speed *= -0.25;
    }
    v.pos.y = v.kind === 'glider' ? 0.15 + Math.min(0.5, Math.abs(v.speed) / 30) : 0;
  }

  /** Camera distance and height depend on the vehicle (chase cam for cars, high orbit for the eVTOL). */
  cameraRig(): { dist: number; height: number } {
    switch (this.mode) {
      case 'supercar':
        return { dist: 9, height: 3.2 };
      case 'glider':
        return { dist: 10, height: 3.5 };
      case 'evtol':
        return { dist: 16, height: 6 };
      case 'parachute':
        return { dist: 14, height: 7 };
      case 'tram':
        return { dist: 14, height: 6 };
      default:
        return { dist: 6.5, height: 2.6 };
    }
  }
}
