// L2 — Day/night cycle driven by the simulation clock. The same sun that lights the scene feeds the solar
// roofs in the Energy engine, so what you see (dusk, lit windows) is what the city can compute.

import * as THREE from 'three';
import { sunFactor } from '../domain/sim';

const DAY_TOP = new THREE.Color('#7fb7e6');
const DUSK_TOP = new THREE.Color('#e7a26b');
const NIGHT_TOP = new THREE.Color('#0b1426');

export class Sky {
  readonly sun = new THREE.DirectionalLight('#fff2d6', 2.4);
  readonly hemi = new THREE.HemisphereLight('#cfe7ff', '#6f6a4a', 0.9);
  readonly moon = new THREE.DirectionalLight('#9fb4ff', 0.0);
  private stars: THREE.Points;

  constructor(private scene: THREE.Scene) {
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -230;
    c.right = c.top = 230;
    c.near = 10;
    c.far = 700;
    this.sun.shadow.bias = -0.0006;
    scene.add(this.sun, this.sun.target, this.hemi, this.moon);
    const pts: number[] = [];
    for (let i = 0; i < 900; i++) {
      const u = Math.random() * Math.PI * 2;
      const v = Math.random() * 0.45 * Math.PI;
      pts.push(Math.cos(u) * Math.cos(v) * 900, Math.sin(v) * 900 + 40, Math.sin(u) * Math.cos(v) * 900);
    }
    this.stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0 }));
    scene.add(this.stars);
    scene.fog = new THREE.Fog('#bcd3e6', 260, 900);
  }

  /** hour in [0,24). Returns the night factor 0..1 used to light windows and lamps. */
  update(hour: number, focus: THREE.Vector3, nightMaterials: THREE.MeshStandardMaterial[]): number {
    const s = sunFactor(hour);
    const angle = ((hour - 6) / 12) * Math.PI; // east at 6h, zenith at noon, west at 18h
    this.sun.position.set(focus.x + Math.cos(angle) * 300, Math.max(-80, Math.sin(angle) * 320), focus.z - 120);
    this.sun.target.position.copy(focus);
    this.sun.intensity = 2.6 * Math.min(1, s * 1.6);
    this.sun.color.set(s < 0.3 ? '#ffc58f' : '#fff2d6');
    this.moon.intensity = s > 0 ? 0 : 0.35;
    this.moon.position.set(focus.x - 200, 260, focus.z + 100);
    this.hemi.intensity = 0.25 + 0.75 * s;
    const night = 1 - Math.min(1, s * 3);
    const top = s > 0.25 ? DAY_TOP.clone() : s > 0 ? DUSK_TOP.clone().lerp(DAY_TOP, s * 4) : NIGHT_TOP.clone();
    if (s === 0) top.lerp(DUSK_TOP, 0);
    this.scene.background = top;
    (this.scene.fog as THREE.Fog).color.copy(top).lerp(new THREE.Color('#ffffff'), 0.15 * (1 - night));
    (this.stars.material as THREE.PointsMaterial).opacity = night * 0.9;
    for (const m of nightMaterials) m.emissiveIntensity = 0.12 + night * 1.6;
    return night;
  }
}
