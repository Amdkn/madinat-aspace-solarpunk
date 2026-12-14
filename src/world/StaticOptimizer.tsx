// Fluidity pass: draw what the camera can see, as few times as possible — without changing the look.
//
// After the city has loaded, every mesh that has not moved for a while (not skinned, not instanced, not
// transparent) is merged with its look-alikes — same material *appearance*, same shadow flags, same vertex
// attributes — inside 50 m spatial cells. Hundreds of draws become a few per cell, and a cell outside the
// camera's view is skipped entirely (frustum culling per cell: the city only renders the part you look at).
//
// Nothing is removed or rewritten: originals stay in the React tree, only hidden (visible = false), so raycasts —
// camera spring arm, collisions — still hit them. Meshes under a pointer handler are never batched.
// A watchdog dissolves any batch whose members move, change material or get hidden, putting the originals back,
// so interactive and animated objects keep working exactly as before. ?noopt turns the whole pass off.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const OPT_OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).has('noopt');

const CELL = 50;
const WARMUP_S = 4;
const STABLE_S = 1.5;

interface Member {
  mesh: THREE.Mesh;
  matrix: THREE.Matrix4;
  materialSig: string;
  /** Batched in the space of its highest rigid ancestor (which may move; the member must not move inside it). */
  anchor: THREE.Object3D | null;
  color: THREE.Color;
}
type Snap = { meshes: Map<THREE.Mesh, { w: THREE.Matrix4 }>; world: Map<THREE.Object3D, THREE.Matrix4> };
interface Batch {
  merged: THREE.Mesh;
  members: Member[];
}

function materialSig(m: THREE.Material): string {
  const s = m as THREE.MeshStandardMaterial & THREE.MeshPhysicalMaterial;
  return [
    m.type, s.emissive?.getHexString(), s.emissiveIntensity, s.roughness, s.metalness,
    m.opacity, m.transparent, m.side, s.map?.uuid, s.normalMap?.uuid, s.roughnessMap?.uuid, s.emissiveMap?.uuid,
    s.vertexColors, s.wireframe, s.flatShading, s.transmission, s.clearcoat, m.depthWrite, m.alphaTest, s.envMapIntensity,
  ].join('|');
}

function effectivelyVisible(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** A mesh under an R3F pointer handler (onClick, onPointerOver…) stays as it is. */
function interactive(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    const r = (p as unknown as { __r3f?: { eventCount?: number; handlers?: Record<string, unknown> } }).__r3f;
    if (r && ((r.eventCount ?? 0) > 0 || (r.handlers && Object.keys(r.handlers).length > 0))) return true;
  }
  return false;
}

function eligible(o: THREE.Object3D): o is THREE.Mesh {
  const m = o as THREE.Mesh;
  if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return false;
  if (Array.isArray(m.material) || !m.material || m.material.transparent) return false;
  if (m.morphTargetInfluences?.length) return false;
  if (!m.geometry?.getAttribute('position') || m.userData.noBatch) return false;
  return m.layers.isEnabled(0) && effectivelyVisible(m) && !interactive(m);
}

const _inv = new THREE.Matrix4();
function relative(anchor: THREE.Object3D, world: THREE.Matrix4, anchorWorld = anchor.matrixWorld): THREE.Matrix4 {
  return _inv.copy(anchorWorld).invert().multiply(world).clone();
}
/** Same placement within 1 cm and ~0.06° (inverting matrices 200 m from the origin is not exact). */
function near(a: THREE.Matrix4, b: THREE.Matrix4): boolean {
  for (let i = 0; i < 16; i++) {
    const tol = i >= 12 ? 0.01 : 0.001;
    if (Math.abs(a.elements[i] - b.elements[i]) > tol) return false;
  }
  return true;
}

function attrKey(g: THREE.BufferGeometry): string {
  return ['normal', 'uv', 'color'].filter((a) => g.getAttribute(a)).join(',');
}

/** Geometry in the batch's space, with the member's material colour baked into a vertex colour attribute. */
function prepared(g: THREE.BufferGeometry, matrix: THREE.Matrix4, attrs: string[], color: THREE.Color): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  for (const name of Object.keys(out.attributes)) if (name !== 'position' && !attrs.includes(name)) out.deleteAttribute(name);
  out.morphAttributes = {};
  out.clearGroups();
  const n = out.getAttribute('position').count;
  const own = out.getAttribute('color');
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c[i * 3] = color.r * (own ? own.getX(i) : 1);
    c[i * 3 + 1] = color.g * (own ? own.getY(i) : 1);
    c[i * 3 + 2] = color.b * (own ? own.getZ(i) : 1);
  }
  out.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return out.applyMatrix4(matrix);
}

const CULL_LAYER = 30;
const MIN_PX = 1.5;

export function StaticOptimizer() {
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const small = useRef<{ mesh: THREE.Mesh; r: number; culled: boolean }[]>([]);
  const state = useRef<{ count: number; stableSince: number; lastCount: number; snapshot: Snap | null; snapAt: number; batches: Batch[]; done: boolean; tick: number }>({
    count: -1,
    stableSince: 0,
    lastCount: 0,
    snapshot: null,
    snapAt: 0,
    batches: [],
    done: false,
    tick: 0,
  });

  useEffect(() => {
    const st = state.current;
    return () => {
      for (const b of st.batches) dissolve(b);
      st.batches = [];
      for (const c of small.current) c.mesh.layers.enable(0), c.mesh.layers.disable(CULL_LAYER);
    };
  }, []);

  function dissolve(b: Batch): void {
    for (const m of b.members) m.mesh.visible = true;
    b.merged.removeFromParent();
    b.merged.geometry.dispose();
    (b.merged.material as THREE.Material).dispose();
    b.members = [];
  }

  function build(snapshot: Snap): void {
    const groups = new Map<string, { material: THREE.Material; cast: boolean; receive: boolean; attrs: string[]; members: Member[]; anchor: THREE.Object3D | null }>();
    const center = new THREE.Vector3();
    let moved = 0;
    for (const [mesh, before] of snapshot.meshes) {
      if (!mesh.parent || !eligible(mesh)) continue;
      // Still in the world: batch per 50 m cell. Otherwise find the highest ancestor it moves rigidly with
      // (a walking agent, a floating pavilion) and batch inside that ancestor, which keeps animating.
      let anchor: THREE.Object3D | null = null;
      let matrix = mesh.matrixWorld;
      if (!near(mesh.matrixWorld, before.w)) {
        const chain: THREE.Object3D[] = [];
        for (let p: THREE.Object3D | null = mesh.parent; p && p !== scene; p = p.parent) chain.unshift(p);
        for (const a of chain) {
          const then = snapshot.world.get(a);
          if (!then) continue;
          const rel = relative(a, mesh.matrixWorld);
          if (near(rel, relative(a, before.w, then))) {
            anchor = a;
            matrix = rel;
            break;
          }
        }
        if (!anchor) {
          moved++;
          continue;
        }
      }
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const sig = materialSig(mat);
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      center.copy(mesh.geometry.boundingSphere!.center).applyMatrix4(mesh.matrixWorld);
      const where = anchor ? `a:${anchor.uuid}` : `${Math.floor(center.x / CELL)},${Math.floor(center.z / CELL)}`;
      const attrs = attrKey(mesh.geometry);
      const key = `${sig}#${mesh.castShadow}${mesh.receiveShadow}#${attrs}#${where}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { material: mat, cast: mesh.castShadow, receive: mesh.receiveShadow, attrs: [...new Set([...(attrs ? attrs.split(',') : []), 'color'])], members: [], anchor }));
      g.members.push({ mesh, matrix: matrix.clone(), materialSig: sig, anchor, color: mat.color ? mat.color.clone() : new THREE.Color(1, 1, 1) });
    }
    let before = 0;
    let after = 0;
    for (const g of groups.values()) {
      if (g.members.length < 2) continue;
      const merged = mergeGeometries(g.members.map((m) => prepared(m.mesh.geometry, m.matrix, g.attrs, m.color)), false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      // Same look, colour now per vertex: white base colour, vertex colours on.
      const material = g.material.clone() as THREE.MeshStandardMaterial;
      if (material.color) material.color.set(1, 1, 1);
      material.vertexColors = true;
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = g.cast;
      mesh.receiveShadow = g.receive;
      mesh.name = 'static-batch';
      mesh.matrixAutoUpdate = false;
      mesh.userData.noBatch = true;
      (g.anchor ?? scene).add(mesh);
      for (const m of g.members) m.mesh.visible = false;
      state.current.batches.push({ merged: mesh, members: g.members });
      before += g.members.length;
      after += 1;
    }
    (window as unknown as { __opt: unknown }).__opt = { merged: before, into: after, batches: state.current.batches.length, moved, groups: groups.size };
  }

  useFrame((_, dt) => {
    if (OPT_OFF) return;
    const st = state.current;
    void dt;
    const now = performance.now() / 1000;
    if (!st.done) {
      // Wait until the city has finished streaming in: the mesh count must hold still for STABLE_S seconds.
      if (!st.snapshot) {
        if (now - st.lastCount < 0.5) return;
        st.lastCount = now;
        let n = 0;
        scene.traverse((o) => (o as THREE.Mesh).isMesh && n++);
        if (n !== st.count || n < 50) {
          st.count = n;
          st.stableSince = now;
          return;
        }
        if (now - st.stableSince < WARMUP_S) return;
        st.snapshot = { meshes: new Map(), world: new Map() };
        const why: Record<string, number> = {};
        scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const r = (m as THREE.InstancedMesh).isInstancedMesh ? 'instanced' : (m as THREE.SkinnedMesh).isSkinnedMesh ? 'skinned' : Array.isArray(m.material) ? 'multi' : (m.material as THREE.Material)?.transparent ? 'transparent' : !effectivelyVisible(m) ? 'hidden' : interactive(m) ? 'interactive' : 'ok';
          why[r] = (why[r] ?? 0) + 1;
          st.snapshot!.world.set(o, o.matrixWorld.clone());
          if (eligible(o)) st.snapshot!.meshes.set(o, { w: o.matrixWorld.clone() });
        });
        (window as unknown as { __optWhy: unknown }).__optWhy = why;
        st.snapAt = now;
        return;
      }
      if (now - st.snapAt < STABLE_S) return;
      build(st.snapshot);
      st.snapshot = null;
      st.done = true;
      // Leftovers that keep moving (articulated limbs, props): culled when smaller than ~2 px on screen.
      const batched = new Set(st.batches.flatMap((b) => b.members.map((m) => m.mesh)));
      const list: { mesh: THREE.Mesh; r: number; culled: boolean }[] = [];
      const sc = new THREE.Vector3();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || batched.has(m) || (m as THREE.InstancedMesh).isInstancedMesh || m.name === 'static-batch' || interactive(m)) return;
        if (!m.geometry?.boundingSphere) m.geometry?.computeBoundingSphere();
        const bs = m.geometry?.boundingSphere;
        if (!bs) return;
        m.getWorldScale(sc);
        const r = bs.radius * Math.max(sc.x, sc.y, sc.z);
        if (r > 0 && r < 2) list.push({ mesh: m, r, culled: false });
      });
      small.current = list;
      return;
    }
    st.tick++;
    // Screen-size culling every 4th frame, with hysteresis so nothing flickers at the threshold.
    if (st.tick % 4 === 0 && small.current.length) {
      const cam = camera as THREE.PerspectiveCamera;
      const k = size.height / 2 / Math.tan(((cam.fov ?? 50) * Math.PI) / 360);
      const wp = new THREE.Vector3();
      for (const c of small.current) {
        c.mesh.getWorldPosition(wp);
        const px = (c.r * k) / Math.max(0.1, wp.distanceTo(cam.position));
        if (!c.culled && px < MIN_PX) {
          c.culled = true;
          c.mesh.layers.disable(0);
          c.mesh.layers.enable(CULL_LAYER);
        } else if (c.culled && px > MIN_PX * 1.4) {
          c.culled = false;
          c.mesh.layers.enable(0);
          c.mesh.layers.disable(CULL_LAYER);
        }
      }
      (window as unknown as { __cull: unknown }).__cull = { candidates: small.current.length, culled: small.current.filter((c) => c.culled).length };
    }
    // Watchdog, ~4 times a second: a member that moved, changed look or was hidden gives its batch back.
    if (st.tick % 15 !== 0) return;
    for (const b of st.batches) {
      if (!b.members.length) continue;
      // React may set visible back on a re-render, or hide a parent: either way the batch hands the meshes back.
      const broken = b.members.some((m) => {
        if (!m.mesh.parent || m.mesh.visible) return true;
        const mat = m.mesh.material as THREE.MeshStandardMaterial;
        if (materialSig(mat) !== m.materialSig || (mat.color && !mat.color.equals(m.color))) return true;
        if (m.anchor) return !near(relative(m.anchor, m.mesh.matrixWorld), m.matrix);
        return !effectivelyVisible(m.mesh.parent) || !near(m.mesh.matrixWorld, m.matrix);
      });
      if (broken) dissolve(b);
    }
    st.batches = st.batches.filter((b) => b.members.length);
  });

  return null;
}
