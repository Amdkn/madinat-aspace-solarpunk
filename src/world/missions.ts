// L2 — Mission layer: the waypoint beam (open-world grammar: one luminous column you can see from anywhere),
// the waiting passenger, and the Liberty Ride headquarters (Art Bible prompt 13: oak-and-glass transport
// operations building, garage on the ground floor, dispatch theatre on top, solar roof).

import * as THREE from 'three';
import { LIBERTY_HQ, currentRide } from '../domain/rides';
import type { CityState } from '../domain/sim';
import { MATERIALS } from './city';

export class MissionLayer {
  readonly group = new THREE.Group();
  private beam: THREE.Mesh;
  private ringMark: THREE.Mesh;
  private passenger: THREE.Group;

  constructor() {
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 120, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: '#7fe3d6', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.beam.position.y = 60;
    this.ringMark = new THREE.Mesh(new THREE.RingGeometry(3.2, 4, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7fe3d6', transparent: true, opacity: 0.8 }));
    this.ringMark.position.y = 0.12;
    this.passenger = new THREE.Group();
    const coat = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.9, 4, 8), new THREE.MeshStandardMaterial({ color: '#c75c3a' }));
    coat.position.y = 0.8;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 8), new THREE.MeshStandardMaterial({ color: '#5b3a26' }));
    head.position.y = 1.6;
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.3), MATERIALS.obsidian);
    bag.position.set(0.55, 0.35, 0);
    this.passenger.add(coat, head, bag);
    this.group.add(this.beam, this.ringMark, this.passenger, this.buildHq());
  }

  private buildHq(): THREE.Group {
    const hq = new THREE.Group();
    const glass = MATERIALS.glass;
    for (let f = 0; f < 4; f++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(22, 0.5, 14), MATERIALS.oak);
      slab.position.y = f * 4 + 0.25;
      slab.castShadow = slab.receiveShadow = true;
      hq.add(slab);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(21.6, 3.5, 13.6), glass);
      wall.position.y = f * 4 + 2.25;
      hq.add(wall);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(22, 0.3, 14), MATERIALS.solar);
    roof.position.y = 16.2;
    hq.add(roof);
    for (const x of [-10.5, 10.5]) for (const z of [-6.5, 6.5]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.6, 16, 0.6), MATERIALS.limestone);
      col.position.set(x, 8, z);
      hq.add(col);
    }
    // Garage door, charging bays and a sign band in Liberty Ride blue.
    const door = new THREE.Mesh(new THREE.BoxGeometry(8, 3.2, 0.2), MATERIALS.obsidian);
    door.position.set(0, 1.9, 7.05);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(14, 1.1, 0.25), new THREE.MeshStandardMaterial({ color: '#1e4fa3', emissive: '#2f6fd6', emissiveIntensity: 0.6 }));
    sign.position.set(0, 14.6, 7.15);
    hq.add(door, sign);
    for (let i = 0; i < 4; i++) {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), MATERIALS.gold);
      bay.position.set(-9 + i * 2.8, 0.7, 10);
      hq.add(bay);
    }
    hq.position.set(LIBERTY_HQ.x, 0, LIBERTY_HQ.z);
    // Face the city centre.
    hq.rotation.y = Math.atan2(-LIBERTY_HQ.x, -LIBERTY_HQ.z);
    return hq;
  }

  update(s: CityState, waypoint: { x: number; z: number } | null, time: number): void {
    const on = Boolean(waypoint);
    this.beam.visible = this.ringMark.visible = on;
    if (waypoint) {
      this.beam.position.set(waypoint.x, 60, waypoint.z);
      this.ringMark.position.set(waypoint.x, 0.12, waypoint.z);
      (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.16 + 0.08 * Math.sin(time * 3);
      this.ringMark.scale.setScalar(1 + 0.08 * Math.sin(time * 4));
    }
    const r = currentRide(s);
    this.passenger.visible = Boolean(r && (r.status === 'to_pickup' || r.status === 'offered'));
    if (r) {
      this.passenger.position.set(r.pickup.x, 0, r.pickup.z);
      this.passenger.rotation.y = time * 0.4;
    }
  }
}
