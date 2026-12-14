// L2 — Living layer: agents walking between desk, lounge, meeting table and home; drones carrying work packages
// between pavilions; enclaves rising from blueprints; autonomous traffic and the circular tram.
// Everything here is a *view* of CityState: no gameplay decision is taken in the renderer.

import * as THREE from 'three';
import { RINGS, polar } from '../domain/layout';
import { PAVILION_BY_ID, PAVILIONS } from '../domain/ontology';
import type { Agent, CityState } from '../domain/sim';
import { MATERIALS } from './city';

const ACTIVITY_COLOR: Record<Agent['activity'], string> = {
  working: '#22c55e',
  reviewing: '#3b82f6',
  coffee: '#f59e0b',
  meeting: '#a855f7',
  resting: '#475569',
  walking: '#94a3b8',
  waiting: '#ef4444',
};

export class Actors {
  readonly group = new THREE.Group();
  private bodies: THREE.InstancedMesh;
  private heads: THREE.InstancedMesh;
  private pos = new Map<string, THREE.Vector3>();
  private drones: THREE.InstancedMesh;
  private liveBodies: THREE.InstancedMesh;
  private liveHalos: THREE.InstancedMesh;
  private enclaveMeshes = new Map<string, { solid: THREE.Mesh; blueprint: THREE.Mesh }>();
  private traffic: { mesh: THREE.Mesh; angle: number; lane: number; speed: number }[] = [];
  readonly tram: THREE.Group;
  tramAngle = 0;
  private tmp = new THREE.Object3D();
  private color = new THREE.Color();

  constructor(
    private desks: Map<string, THREE.Vector3[]>,
    private lamps: Map<string, THREE.Mesh[]>,
    agentCount: number,
  ) {
    this.bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.28, 0.9, 4, 8), new THREE.MeshStandardMaterial({ roughness: 0.7 }), agentCount);
    this.heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshStandardMaterial({ color: '#6b4a32', roughness: 0.6 }), agentCount);
    this.bodies.castShadow = this.heads.castShadow = true;
    this.drones = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.7), MATERIALS.gold, 64);
    this.drones.count = 0;
    // Agents read from a live orchestrator: white-gold figures standing on an emerald halo (never simulated).
    this.liveBodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.3, 0.95, 4, 8), new THREE.MeshStandardMaterial({ color: '#f7f1e1', roughness: 0.5, emissive: '#c9a34e', emissiveIntensity: 0.25 }), 200);
    this.liveHalos = new THREE.InstancedMesh(new THREE.RingGeometry(0.45, 0.7, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.85 }), 200);
    this.liveBodies.count = this.liveHalos.count = 0;
    this.liveBodies.castShadow = true;
    this.group.add(this.bodies, this.heads, this.drones, this.liveBodies, this.liveHalos);

    // Autonomous traffic: 14 solar cars on the two boulevard lanes, opposite directions.
    const carGeo = new THREE.BoxGeometry(1.9, 0.9, 4.2);
    const carColors = ['#ece4d0', '#25303b', '#c9a34e', '#168c7b'];
    for (let i = 0; i < 14; i++) {
      const lane = i % 2 === 0 ? RINGS.boulevard.inner + 1.8 : RINGS.boulevard.outer - 1.8;
      const mesh = new THREE.Mesh(carGeo, new THREE.MeshStandardMaterial({ color: carColors[i % 4], metalness: 0.5, roughness: 0.35 }));
      mesh.castShadow = true;
      this.traffic.push({ mesh, angle: (i / 14) * Math.PI * 2, lane, speed: (i % 2 === 0 ? 1 : -1) * (10 + (i % 3) * 2) });
      this.group.add(mesh);
    }
    // Tram: three linked cars.
    this.tram = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const car = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 9), new THREE.MeshStandardMaterial({ color: '#ece4d0', roughness: 0.5 }));
      car.position.set(0, 1.6, k * -9.6);
      car.castShadow = true;
      const band = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.8, 8.6), MATERIALS.glass);
      band.position.y = 0.5;
      car.add(band);
      this.tram.add(car);
    }
    this.group.add(this.tram);
  }

  /** Where an agent wants to be, from its activity (the Life engine's decision made visible). */
  private target(a: Agent, index: number): THREE.Vector3 {
    const p = PAVILION_BY_ID[a.pavilion];
    const desks = this.desks.get(a.pavilion)!;
    switch (a.activity) {
      case 'working':
      case 'reviewing':
      case 'waiting':
        return desks[Math.min(a.desk, desks.length - 1)].clone().add(new THREE.Vector3(0, 0, 0));
      case 'coffee': {
        const c = polar(p.angleDeg - 17, 104 + (index % 3));
        return new THREE.Vector3(c.x, 0, c.z);
      }
      case 'meeting': {
        const m = polar(p.angleDeg + 8 + (index % 3) * 1.2, 92 + (index % 2) * 1.5);
        return new THREE.Vector3(m.x, 0, m.z);
      }
      case 'resting': {
        const h = polar(p.angleDeg + (index % 6) * 3 - 8, RINGS.villas.r - 6);
        return new THREE.Vector3(h.x, 0, h.z);
      }
      default: {
        const g = polar(p.angleDeg + ((index * 37) % 30) - 15, 118);
        return new THREE.Vector3(g.x, 0, g.z);
      }
    }
  }

  update(s: CityState, dt: number, time: number): void {
    const walk = Math.min(40, 2.2 * Math.max(1, s.speed / 4));
    s.agents.forEach((a, i) => {
      const goal = this.target(a, i);
      let cur = this.pos.get(a.id);
      if (!cur) {
        cur = goal.clone();
        this.pos.set(a.id, cur);
      }
      const d = goal.clone().sub(cur);
      const len = d.length();
      // Agents commute home along the radial path instead of swimming across the lagoon.
      if (len > 0.05) cur.add(d.multiplyScalar(Math.min(1, (walk * dt) / len)));
      const moving = len > 0.3;
      const bob = moving ? Math.abs(Math.sin(time * 9 + i)) * 0.08 : 0;
      const yaw = Math.atan2(goal.x - cur.x, goal.z - cur.z);
      this.tmp.position.set(cur.x, 0.75 + bob, cur.z);
      this.tmp.rotation.set(0, yaw, 0);
      this.tmp.scale.setScalar(a.role === 'VP' ? 1.08 : 1);
      this.tmp.updateMatrix();
      this.bodies.setMatrixAt(i, this.tmp.matrix);
      this.color.set(PAVILION_BY_ID[a.pavilion].color);
      if (a.role === 'QA') this.color.lerp(new THREE.Color('#ffffff'), 0.45);
      this.bodies.setColorAt(i, this.color);
      this.tmp.position.y = 1.55 + bob;
      this.tmp.updateMatrix();
      this.heads.setMatrixAt(i, this.tmp.matrix);
    });
    this.bodies.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = true;
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;

    // Desk status lamps: one glance tells who works, reviews, rests.
    for (const p of PAVILIONS) {
      const lamps = this.lamps.get(p.id)!;
      const staff = s.agents.filter((a) => a.pavilion === p.id);
      lamps.forEach((l, k) => {
        const a = staff.find((x) => x.desk === k);
        const atDesk = a && (a.activity === 'working' || a.activity === 'reviewing');
        (l.material as THREE.MeshBasicMaterial).color.set(atDesk ? ACTIVITY_COLOR[a!.activity] : a?.workId ? '#f59e0b' : '#3a4350');
      });
    }

    // Drones: arc over the dome from producer to consumer.
    this.drones.count = Math.min(64, s.packages.length);
    s.packages.slice(0, 64).forEach((pk, i) => {
      const a = polar(PAVILION_BY_ID[pk.from].angleDeg, RINGS.pavilions.center);
      const b = polar(PAVILION_BY_ID[pk.to].angleDeg, RINGS.pavilions.center);
      const t = pk.t;
      const x = THREE.MathUtils.lerp(a.x, b.x, t) * (1 - Math.sin(t * Math.PI) * 0.35);
      const z = THREE.MathUtils.lerp(a.z, b.z, t) * (1 - Math.sin(t * Math.PI) * 0.35);
      this.tmp.position.set(x, 14 + Math.sin(t * Math.PI) * 22, z);
      this.tmp.rotation.set(0, time * 3 + i, 0);
      this.tmp.scale.setScalar(1);
      this.tmp.updateMatrix();
      this.drones.setMatrixAt(i, this.tmp.matrix);
    });
    this.drones.instanceMatrix.needsUpdate = true;

    this.updateLive(s, time);
    this.updateEnclaves(s, time);

    for (const c of this.traffic) {
      c.angle += (c.speed / c.lane) * dt;
      const p = polar((c.angle * 180) / Math.PI, c.lane);
      c.mesh.position.set(p.x, 0.6, p.z);
      c.mesh.rotation.y = c.angle + (c.speed > 0 ? Math.PI : 0);
    }
    this.tramAngle += (9 / RINGS.tram.r) * dt;
    const tp = polar((this.tramAngle * 180) / Math.PI, RINGS.tram.r);
    this.tram.position.set(tp.x, 0, tp.z);
    this.tram.rotation.y = this.tramAngle + Math.PI;
  }

  private updateLive(s: CityState, time: number): void {
    const live = (s.liveAgents ?? []).slice(0, 200);
    const perPav = new Map<string, number>();
    let n = 0;
    for (const a of live) {
      let x = 0;
      let z = -16;
      if (a.pavilion) {
        const k = perPav.get(a.pavilion) ?? 0;
        perPav.set(a.pavilion, k + 1);
        const p = polar(PAVILION_BY_ID[a.pavilion].angleDeg - 16 + (k % 9) * 4, 88.5 + Math.floor(k / 9) * 2.2);
        x = p.x;
        z = p.z;
      }
      const busy = a.status === 'working' ? Math.abs(Math.sin(time * 6 + n)) * 0.06 : 0;
      this.tmp.position.set(x, 0.8 + busy, z);
      this.tmp.rotation.set(0, 0, 0);
      this.tmp.scale.setScalar(1);
      this.tmp.updateMatrix();
      this.liveBodies.setMatrixAt(n, this.tmp.matrix);
      this.tmp.position.y = 0.06;
      this.tmp.updateMatrix();
      this.liveHalos.setMatrixAt(n, this.tmp.matrix);
      this.liveHalos.setColorAt(n, this.color.set(a.waiting ? '#ef4444' : a.status === 'working' ? '#34d399' : '#64748b'));
      n++;
    }
    this.liveBodies.count = this.liveHalos.count = n;
    this.liveBodies.instanceMatrix.needsUpdate = this.liveHalos.instanceMatrix.needsUpdate = true;
    if (this.liveHalos.instanceColor) this.liveHalos.instanceColor.needsUpdate = true;
  }

  private updateEnclaves(s: CityState, time: number): void {
    for (const e of s.enclaves) {
      let m = this.enclaveMeshes.get(e.id);
      if (!m) {
        const p = polar(e.angleDeg, e.r);
        const solid = new THREE.Mesh(new THREE.BoxGeometry(12, 10, 12), MATERIALS.limestone);
        solid.castShadow = true;
        const blueprint = new THREE.Mesh(new THREE.BoxGeometry(12.2, 10.2, 12.2), new THREE.MeshBasicMaterial({ color: '#7fe3d6', wireframe: true, transparent: true, opacity: 0.8 }));
        for (const o of [solid, blueprint]) {
          o.position.set(p.x, 5, p.z);
          o.rotation.y = (e.angleDeg * Math.PI) / 180;
          this.group.add(o);
        }
        const roof = new THREE.Mesh(new THREE.BoxGeometry(11, 0.3, 11), MATERIALS.solar);
        roof.position.y = 5.2;
        solid.add(roof);
        m = { solid, blueprint };
        this.enclaveMeshes.set(e.id, m);
      }
      const h = e.status === 'operational' ? 1 : e.progress;
      m.solid.visible = h > 0.01;
      m.solid.scale.set(1, Math.max(0.01, h), 1);
      m.solid.position.y = 5 * Math.max(0.01, h);
      m.blueprint.visible = e.status !== 'operational';
      (m.blueprint.material as THREE.MeshBasicMaterial).opacity = e.status === 'awaiting_go' ? 0.4 + 0.4 * Math.abs(Math.sin(time * 2)) : 0.6;
    }
  }
}
