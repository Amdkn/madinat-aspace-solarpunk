// L2 — The Forge's Portal Gallery (Art Bible prompt 14): three monumental frames in the garden west of the Forge
// pavilion. Walk in (E) and you are inside a product:
//   Dunes solaires     — a time trial through golden energy arches (the rover test track);
//   Planétarium        — the WorkGraph as holons above an infinite reflecting pool, live from the simulation;
//   Grille d'architecte — a metric sandbox to prototype with the modular city kit (Art Bible prompt 19).
// Each world is its own scene, so the city keeps its frame budget while you are away.

import * as THREE from 'three';
import { polar } from '../domain/layout';
import { PAVILIONS, PAVILION_BY_ID, RECIPES, type WorkKind } from '../domain/ontology';
import type { CityState } from '../domain/sim';
import { MATERIALS } from './city';

export type PortalId = 'dunes' | 'planetarium' | 'grid';

export const PORTALS: { id: PortalId; label: string; angleDeg: number; color: string; sky: string }[] = [
  { id: 'dunes', label: 'Dunes solaires', angleDeg: 172, color: '#f2b84b', sky: '#f6c98a' },
  { id: 'planetarium', label: 'Planétarium de Bayt al-Hikma', angleDeg: 180, color: '#7fe3d6', sky: '#060b1c' },
  { id: 'grid', label: "Grille d'architecte", angleDeg: 188, color: '#8fb8ff', sky: '#dfe8f2' },
];
const PORTAL_R = 119;

export function portalPosition(id: PortalId): { x: number; z: number } {
  return polar(PORTALS.find((p) => p.id === id)!.angleDeg, PORTAL_R);
}

/** The three frames standing in the city. */
export function buildPortalFrames(): THREE.Group {
  const g = new THREE.Group();
  for (const p of PORTALS) {
    const frame = new THREE.Group();
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7, 0.8), MATERIALS.limestone);
      post.position.set(side * 3, 3.5, 0);
      frame.add(post);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(3, 0.35, 8, 32, Math.PI), MATERIALS.gold);
    arch.position.y = 7;
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 9.5), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    veil.position.y = 5;
    veil.name = 'veil';
    frame.add(arch, veil);
    const pos = portalPosition(p.id);
    frame.position.set(pos.x, 0, pos.z);
    frame.rotation.y = ((p.angleDeg + 90) * Math.PI) / 180;
    g.add(frame);
  }
  return g;
}

// ---------------------------------------------------------------------------------------------------------------

export interface PortalWorld {
  id: PortalId;
  scene: THREE.Scene;
  /** Walkable radius around the origin. */
  bound: number;
  spawn: THREE.Vector3;
  update(dt: number, time: number, player: THREE.Vector3, s: CityState): string | null;
  click?(point: THREE.Vector3, remove: boolean): void;
  status(): string;
}

function baseScene(sky: string, fog: [number, number]): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(sky);
  scene.fog = new THREE.Fog(sky, fog[0], fog[1]);
  const sun = new THREE.DirectionalLight('#fff3dc', 2.2);
  sun.position.set(80, 140, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const c = sun.shadow.camera;
  c.left = c.bottom = -120;
  c.right = c.top = 120;
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#806a4a', 0.8));
  return scene;
}

function returnGate(scene: THREE.Scene): void {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.25, 8, 40), MATERIALS.gold);
  ring.position.set(0, 3, 9);
  const veil = new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), new THREE.MeshBasicMaterial({ color: '#e8dfc8', transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
  veil.position.copy(ring.position);
  scene.add(ring, veil);
}

/** Dunes solaires — pass the energy arches in order, as fast as you can. Best time is kept in the save. */
function dunes(): PortalWorld {
  const scene = baseScene('#f6c98a', [120, 420]);
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(600, 600, 120, 120).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e3b778', roughness: 1, flatShading: true }));
  const pos = sand.geometry.attributes.position as THREE.BufferAttribute;
  const height = (x: number, z: number) => (Math.hypot(x, z) < 20 ? 0 : Math.sin(x * 0.045) * 2.2 + Math.cos(z * 0.037) * 1.8 + Math.sin((x + z) * 0.02) * 2.5);
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  sand.geometry.computeVertexNormals();
  sand.receiveShadow = true;
  scene.add(sand);
  returnGate(scene);
  const course = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    const r = 70 + (i % 2) * 35;
    return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
  });
  const arches = course.map((p, i) => {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(5, 0.5, 10, 40, Math.PI), new THREE.MeshStandardMaterial({ color: '#c9a34e', emissive: '#f2b84b', emissiveIntensity: i === 0 ? 1 : 0.15, metalness: 0.6 }));
    arch.position.set(p.x, height(p.x, p.z), p.z);
    arch.lookAt(0, arch.position.y, 0);
    arch.castShadow = true;
    scene.add(arch);
    return arch;
  });
  let next = 0;
  let started = 0;
  let elapsed = 0;
  let best: number | null = null;
  return {
    id: 'dunes',
    scene,
    bound: 200,
    spawn: new THREE.Vector3(0, 0, 0),
    update(_dt, time, player, s) {
      player.y = Math.max(player.y, height(player.x, player.z));
      best = s.portalBest?.dunes ?? best;
      if (next < course.length) elapsed = started ? time - started : 0;
      arches.forEach((a, i) => ((a.material as THREE.MeshStandardMaterial).emissiveIntensity = i === next ? 1 + 0.5 * Math.sin(time * 5) : i < next ? 0.05 : 0.15));
      if (next < course.length && Math.hypot(player.x - course[next].x, player.z - course[next].z) < 5) {
        if (next === 0) started = time;
        next++;
        if (next === course.length) {
          const t = time - started;
          s.portalBest ??= {};
          const record = !s.portalBest.dunes || t < s.portalBest.dunes;
          if (record) s.portalBest.dunes = Math.round(t * 10) / 10;
          s.journal.push({ at: s.minutes, type: 'portal', text: `Dunes solaires : parcours en ${t.toFixed(1)} s${record ? ' (record)' : ''}.`, source: 'sim' });
          return `Parcours terminé en ${t.toFixed(1)} s${record ? ' — record !' : ''}. Repassez l'arche 1 pour recommencer.`;
        }
        return `Arche ${next}/${course.length}`;
      }
      if (next === course.length && Math.hypot(player.x - course[0].x, player.z - course[0].z) < 5) {
        next = 1;
        started = time;
        return 'Nouveau départ !';
      }
      return null;
    },
    status: () => `Arches ${next}/${course.length} · ${elapsed.toFixed(1)} s${best ? ` · record ${best} s` : ''} — courez (Maj) d'arche en arche`,
  };
}

/** Planétarium — each pavilion is a holon; its work items orbit it; recipes are the light bridges between them. */
function planetarium(): PortalWorld {
  const scene = baseScene('#060b1c', [200, 600]);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(400, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#16304f', metalness: 0.35, roughness: 0.18, emissive: '#0b1a30', emissiveIntensity: 0.6 }));
  scene.add(pool);
  const stars: number[] = [];
  for (let i = 0; i < 1500; i++) stars.push((Math.random() - 0.5) * 900, 30 + Math.random() * 300, (Math.random() - 0.5) * 900);
  scene.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(stars, 3)), new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false })));
  returnGate(scene);
  const R = 26;
  const centre = (id: string) => {
    const p = polar(PAVILION_BY_ID[id as keyof typeof PAVILION_BY_ID].angleDeg, R);
    return new THREE.Vector3(p.x, 5.5, p.z);
  };
  const holons = PAVILIONS.map((p) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(3, 32, 16), new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }));
    m.position.copy(centre(p.id));
    scene.add(m);
    return { p, m };
  });
  const bridges = new THREE.Group();
  for (const k of Object.keys(RECIPES) as WorkKind[]) {
    for (const need of RECIPES[k].needs) {
      const from = centre(RECIPES[need].from);
      const to = centre(RECIPES[k].from);
      const curve = new THREE.QuadraticBezierCurve3(from, new THREE.Vector3(0, 14, 0).lerp(from.clone().add(to).multiplyScalar(0.5), 0.4), to);
      bridges.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.12, 6), new THREE.MeshBasicMaterial({ color: '#c9a34e', transparent: true, opacity: 0.7 })));
    }
  }
  scene.add(bridges);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(4, 1), new THREE.MeshStandardMaterial({ color: '#c9a34e', wireframe: true, emissive: '#c9a34e', emissiveIntensity: 0.4 }));
  core.position.y = 9;
  scene.add(core);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial(), 600);
  dots.count = 0;
  scene.add(dots);
  const tmp = new THREE.Object3D();
  const col = new THREE.Color();
  const STATUS_COL: Record<string, string> = { backlog: '#94a3b8', in_progress: '#22c55e', fix: '#f59e0b', review: '#3b82f6', ready: '#3b82f6', blocked: '#ef4444', partial: '#fb923c', merged: '#e8dfc8' };
  let summary = '';
  return {
    id: 'planetarium',
    scene,
    bound: 90,
    spawn: new THREE.Vector3(0, 0, 0),
    update(_dt, time, _player, s) {
      core.rotation.y = time * 0.2;
      const items = s.work.slice(-600);
      dots.count = items.length;
      const perPav = new Map<string, number>();
      items.forEach((w, i) => {
        const k = perPav.get(w.pavilion) ?? 0;
        perPav.set(w.pavilion, k + 1);
        const c = centre(w.pavilion);
        const ring = 4.5 + (k % 5) * 0.9;
        const a = time * (w.source === 'live' ? 0.25 : 0.6) + k * 2.399;
        tmp.position.set(c.x + Math.cos(a) * ring, c.y + Math.sin(k * 1.3) * 1.5, c.z + Math.sin(a) * ring);
        tmp.scale.setScalar(w.source === 'live' ? 1.4 : 1);
        tmp.updateMatrix();
        dots.setMatrixAt(i, tmp.matrix);
        dots.setColorAt(i, col.set(w.source === 'live' ? '#34d399' : STATUS_COL[w.status] ?? '#ffffff'));
      });
      dots.instanceMatrix.needsUpdate = true;
      if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
      holons.forEach(({ p, m }) => m.scale.setScalar(1 + Math.min(1, (perPav.get(p.id) ?? 0) / 12) * 0.6 + 0.04 * Math.sin(time * 2 + p.angleDeg)));
      const live = items.filter((w) => w.source === 'live').length;
      summary = `${items.length} éléments en orbite (${live} LIVE en vert) · ponts dorés = chaîne de valeur`;
      return null;
    },
    status: () => summary,
  };
}

/** Grille d'architecte — place and remove kit pieces on a 2 m grid (click / right-click, 5–8 to choose). */
function grid(): PortalWorld {
  const scene = baseScene('#dfe8f2', [150, 500]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.9 }));
  floor.receiveShadow = true;
  scene.add(floor, new THREE.GridHelper(200, 100, '#8fb8ff', '#c9d6e6'));
  returnGate(scene);
  const kit: { name: string; make: () => THREE.Object3D }[] = [
    { name: 'Arche calcaire', make: () => { const g = new THREE.Group(); for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4, 0.6), MATERIALS.limestone); c.position.set(s * 1.4, 2, 0); g.add(c); } const a = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.3, 8, 20, Math.PI), MATERIALS.limestone); a.position.y = 4; g.add(a); return g; } },
    { name: 'Tour à vent', make: () => { const g = new THREE.Group(); const t = new THREE.Mesh(new THREE.BoxGeometry(1.6, 7, 1.6), MATERIALS.limestone); t.position.y = 3.5; const cap = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 2), MATERIALS.gold); cap.position.y = 7.3; g.add(t, cap); return g; } },
    { name: 'Canopée solaire', make: () => { const g = new THREE.Group(); const p = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.15, 3.6), MATERIALS.solar); p.position.y = 3.2; p.rotation.x = -0.15; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.2), MATERIALS.oak); c.position.y = 1.6; g.add(p, c); return g; } },
    { name: 'Fontaine qanat', make: () => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.6, 24), MATERIALS.limestone); b.position.y = 0.3; const w = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.1, 24), MATERIALS.water); w.position.y = 0.62; g.add(b, w); return g; } },
  ];
  let selected = 0;
  const placed = new Map<string, THREE.Object3D>();
  return {
    id: 'grid',
    scene,
    bound: 95,
    spawn: new THREE.Vector3(0, 0, 0),
    update: () => null,
    click(point, remove) {
      const gx = Math.round(point.x / 2) * 2;
      const gz = Math.round(point.z / 2) * 2;
      if (Math.hypot(gx, gz - 9) < 4) return; // keep the way home clear
      const key = `${gx},${gz}`;
      const cur = placed.get(key);
      if (cur) {
        scene.remove(cur);
        placed.delete(key);
      }
      if (remove) return;
      const o = kit[selected].make();
      o.position.set(gx, 0, gz);
      o.traverse((m) => (m.castShadow = true));
      scene.add(o);
      placed.set(key, o);
    },
    status: () => `Pièce : ${kit[selected].name} (5–8 pour changer) · clic poser · clic droit retirer · ${placed.size} pièces`,
    // exposed through select() below
    ...{ select: (i: number) => (selected = Math.max(0, Math.min(kit.length - 1, i))) },
  } as PortalWorld & { select(i: number): void };
}

export function buildPortalWorlds(): Record<PortalId, PortalWorld & { select?(i: number): void }> {
  return { dunes: dunes(), planetarium: planetarium(), grid: grid() };
}
