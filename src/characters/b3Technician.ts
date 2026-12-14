// Character chain, step 2–4 (Art Bible §9 + §11: image → 3D model → rig → motion → GLB → runtime).
// Reference image: "Solarpunk Utility Jumpsuit Turnaround.png" (Drive, MAS Art Bible folder), a B3 technician:
// navy utility jumpsuit, emerald shoulder panels, piping, cuffs and cargo-pocket trims, black belt and knee pads,
// rolled 3/4 sleeves, wrist terminal, emerald-tinted AR glasses, dark curly hair in a bun, emerald-trimmed shoes.
// Model: low-poly parts (Art Bible: stylised realism within a browser budget), one SkinnedMesh with vertex colours.
// Rig: an 18-bone humanoid skeleton (Mixamo-like names), each part skinned to its bone.
// Motion: four keyframed clips — Idle, Walk, Work (checks her wrist terminal), Wave.
// scripts/export-character.mjs writes this to public/models/b3-technician.glb; the game loads that file.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const B3_COLORS = {
  navy: '#1c2438',
  navyDark: '#141a2a',
  emerald: '#1fb86a',
  black: '#101215',
  skin: '#a8714f',
  hair: '#2a1a12',
  steel: '#9aa3ad',
  glass: '#7fe8b8',
};

type BoneName =
  | 'Hips' | 'Spine' | 'Chest' | 'Neck' | 'Head'
  | 'LeftShoulder' | 'LeftArm' | 'LeftForeArm' | 'LeftHand'
  | 'RightShoulder' | 'RightArm' | 'RightForeArm' | 'RightHand'
  | 'LeftUpLeg' | 'LeftLeg' | 'LeftFoot'
  | 'RightUpLeg' | 'RightLeg';

// Bind pose (metres, standing on y = 0, facing +z). [parent, x, y, z] — positions are world-space in bind pose.
const BONES: [BoneName, BoneName | null, number, number, number][] = [
  ['Hips', null, 0, 0.95, 0],
  ['Spine', 'Hips', 0, 1.07, 0],
  ['Chest', 'Spine', 0, 1.25, 0],
  ['Neck', 'Chest', 0, 1.45, 0],
  ['Head', 'Neck', 0, 1.54, 0],
  ['LeftShoulder', 'Chest', 0.08, 1.42, 0],
  ['LeftArm', 'LeftShoulder', 0.19, 1.41, 0],
  ['LeftForeArm', 'LeftArm', 0.2, 1.13, 0],
  ['LeftHand', 'LeftForeArm', 0.205, 0.88, 0],
  ['RightShoulder', 'Chest', -0.08, 1.42, 0],
  ['RightArm', 'RightShoulder', -0.19, 1.41, 0],
  ['RightForeArm', 'RightArm', -0.2, 1.13, 0],
  ['RightHand', 'RightForeArm', -0.205, 0.88, 0],
  ['LeftUpLeg', 'Hips', 0.095, 0.9, 0],
  ['LeftLeg', 'LeftUpLeg', 0.095, 0.49, 0],
  ['LeftFoot', 'LeftLeg', 0.095, 0.08, 0],
  ['RightUpLeg', 'Hips', -0.095, 0.9, 0],
  ['RightLeg', 'RightUpLeg', -0.095, 0.49, 0],
];
// The right foot hangs from RightLeg (rigid shoe), keeping 18 bones.

interface Part {
  geo: THREE.BufferGeometry;
  color: string;
  bone: BoneName;
}

const C = B3_COLORS;
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cap = (r: number, len: number, seg = 10) => new THREE.CapsuleGeometry(r, len, 4, seg);
const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) =>
  g.scale(sx, sy, sz).rotateX(rx).rotateZ(rz).translate(x, y, z);

function parts(): Part[] {
  const P: Part[] = [];
  const add = (geo: THREE.BufferGeometry, color: string, bone: BoneName) => P.push({ geo, color, bone });
  // Pelvis, belt and buckle.
  add(place(box(0.32, 0.18, 0.21), 0, 0.93, 0), C.navy, 'Hips');
  add(place(box(0.34, 0.055, 0.23), 0, 1.01, 0), C.black, 'Hips');
  add(place(box(0.07, 0.045, 0.02), 0, 1.01, 0.12), C.steel, 'Hips');
  // Abdomen and chest of the jumpsuit, zip, emerald shoulder panels and piping.
  add(place(cap(0.13, 0.12), 0, 1.12, 0, 1.05, 1, 0.78), C.navy, 'Spine');
  add(place(cap(0.15, 0.16), 0, 1.3, 0, 1.12, 1, 0.78), C.navy, 'Chest');
  add(place(box(0.012, 0.3, 0.01), 0, 1.27, 0.118), C.steel, 'Chest');
  for (const s of [-1, 1]) {
    add(place(box(0.1, 0.035, 0.2), s * 0.12, 1.43, 0, 1, 1, 1, 0, s * -0.25), C.emerald, 'Chest');
    add(place(box(0.008, 0.26, 0.008), s * 0.07, 1.27, 0.115, 1, 1, 1, 0, s * 0.12), C.emerald, 'Chest');
  }
  // Collar, neck, head, hair and bun, AR glasses.
  add(place(new THREE.CylinderGeometry(0.06, 0.07, 0.07, 12), 0, 1.47, 0), C.navy, 'Neck');
  add(place(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 10), 0, 1.52, 0), C.skin, 'Neck');
  add(place(new THREE.SphereGeometry(0.1, 16, 12), 0, 1.63, 0.005, 0.9, 1.15, 1), C.skin, 'Head');
  add(place(new THREE.SphereGeometry(0.104, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.1), 0, 1.65, -0.006, 0.93, 1.12, 1.03), C.hair, 'Head');
  add(place(new THREE.SphereGeometry(0.055, 10, 8), 0, 1.71, -0.08), C.hair, 'Head');
  add(place(box(0.16, 0.035, 0.01), 0, 1.645, 0.092), C.glass, 'Head');
  // Arms: navy sleeve rolled to 3/4 with an emerald cuff, bare forearm, hand; wrist terminal on the left.
  for (const [s, side] of [[1, 'Left'], [-1, 'Right']] as const) {
    add(place(cap(0.055, 0.2), s * 0.195, 1.28, 0), C.navy, `${side}Arm`);
    add(place(box(0.012, 0.22, 0.012), s * 0.25, 1.28, 0), C.emerald, `${side}Arm`);
    add(place(cap(0.05, 0.06), s * 0.2, 1.08, 0), C.navy, `${side}ForeArm`);
    add(place(new THREE.CylinderGeometry(0.056, 0.056, 0.035, 12), s * 0.2, 1.04, 0), C.emerald, `${side}ForeArm`);
    add(place(cap(0.042, 0.14), s * 0.203, 0.95, 0), C.skin, `${side}ForeArm`);
    add(place(new THREE.SphereGeometry(0.045, 10, 8), s * 0.206, 0.85, 0.005, 0.8, 1.25, 0.65), C.skin, `${side}Hand`);
    if (side === 'Left') {
      add(place(box(0.055, 0.035, 0.065), s * 0.203, 0.91, 0.01), C.black, 'LeftForeArm');
      add(place(box(0.04, 0.004, 0.045), s * 0.203, 0.929, 0.01), C.emerald, 'LeftForeArm');
    }
  }
  // Legs: navy trousers, cargo pockets with emerald trim, outer emerald stripe, knee pads, emerald-trimmed shoes.
  for (const [s, up, low] of [[1, 'LeftUpLeg', 'LeftLeg'], [-1, 'RightUpLeg', 'RightLeg']] as const) {
    add(place(cap(0.078, 0.3), s * 0.095, 0.7, 0), C.navy, up);
    add(place(box(0.035, 0.17, 0.12), s * 0.172, 0.68, 0), C.navyDark, up);
    add(place(box(0.008, 0.17, 0.004), s * 0.19, 0.68, 0.058), C.emerald, up);
    add(place(cap(0.062, 0.3), s * 0.095, 0.29, 0), C.navy, low);
    add(place(box(0.006, 0.34, 0.006), s * 0.157, 0.3, 0), C.emerald, low);
    add(place(box(0.1, 0.12, 0.03), s * 0.095, 0.5, 0.06), C.black, low);
    const foot: BoneName = s > 0 ? 'LeftFoot' : 'RightLeg';
    add(place(box(0.1, 0.075, 0.25), s * 0.095, 0.04, 0.045), C.black, foot);
    add(place(box(0.104, 0.018, 0.254), s * 0.095, 0.012, 0.045), C.emerald, foot);
  }
  return P;
}

function q(x = 0, y = 0, z = 0): number[] {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)).toArray();
}

/** A quaternion track from Euler keyframes [time, x, y, z]. */
function rot(bone: BoneName, keys: [number, number, number, number][]): THREE.QuaternionKeyframeTrack {
  return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, keys.map((k) => k[0]), keys.flatMap((k) => q(k[1], k[2], k[3])));
}

function clips(): THREE.AnimationClip[] {
  const idle = new THREE.AnimationClip('Idle', 3, [
    rot('Chest', [[0, 0, 0, 0], [1.5, -0.035, 0, 0], [3, 0, 0, 0]]),
    rot('Head', [[0, 0, 0, 0], [1, 0, 0.25, 0], [2, 0.05, -0.2, 0], [3, 0, 0, 0]]),
    rot('LeftArm', [[0, 0, 0, 0.05], [1.5, 0.04, 0, 0.07], [3, 0, 0, 0.05]]),
    rot('RightArm', [[0, 0, 0, -0.05], [1.5, 0.04, 0, -0.07], [3, 0, 0, -0.05]]),
  ]);
  // Legs swing around x (negative = forward); knees only bend backwards; arms counter-swing.
  const T = 1.0;
  const walk = new THREE.AnimationClip('Walk', T, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, T / 4, T / 2, (3 * T) / 4, T], [0, 0.95, 0, 0, 0.975, 0, 0, 0.95, 0, 0, 0.975, 0, 0, 0.95, 0]),
    rot('Hips', [[0, 0, 0.08, 0], [T / 2, 0, -0.08, 0], [T, 0, 0.08, 0]]),
    rot('LeftUpLeg', [[0, -0.5, 0, 0], [T / 2, 0.45, 0, 0], [T, -0.5, 0, 0]]),
    rot('RightUpLeg', [[0, 0.45, 0, 0], [T / 2, -0.5, 0, 0], [T, 0.45, 0, 0]]),
    rot('LeftLeg', [[0, 0.1, 0, 0], [T / 4, 0.05, 0, 0], [T / 2, 0.75, 0, 0], [(3 * T) / 4, 0.4, 0, 0], [T, 0.1, 0, 0]]),
    rot('RightLeg', [[0, 0.75, 0, 0], [T / 4, 0.4, 0, 0], [T / 2, 0.1, 0, 0], [(3 * T) / 4, 0.05, 0, 0], [T, 0.75, 0, 0]]),
    rot('LeftArm', [[0, 0.4, 0, 0.06], [T / 2, -0.4, 0, 0.06], [T, 0.4, 0, 0.06]]),
    rot('RightArm', [[0, -0.4, 0, -0.06], [T / 2, 0.4, 0, -0.06], [T, -0.4, 0, -0.06]]),
    rot('LeftForeArm', [[0, -0.15, 0, 0], [T / 2, -0.45, 0, 0], [T, -0.15, 0, 0]]),
    rot('RightForeArm', [[0, -0.45, 0, 0], [T / 2, -0.15, 0, 0], [T, -0.45, 0, 0]]),
    rot('Chest', [[0, 0, -0.06, 0], [T / 2, 0, 0.06, 0], [T, 0, -0.06, 0]]),
  ]);
  // She raises her left forearm and reads the wrist terminal, tapping it with the right hand.
  const work = new THREE.AnimationClip('Work', 3, [
    rot('LeftArm', [[0, -0.55, 0, 0.25], [3, -0.55, 0, 0.25]]),
    rot('LeftForeArm', [[0, -1.35, 0.5, 0], [3, -1.35, 0.5, 0]]),
    rot('RightArm', [[0, -0.6, 0, -0.35], [3, -0.6, 0, -0.35]]),
    rot('RightForeArm', [[0, -1.25, -0.7, 0], [0.4, -1.4, -0.7, 0], [0.8, -1.25, -0.7, 0], [1.6, -1.25, -0.7, 0], [2.0, -1.4, -0.7, 0], [2.4, -1.25, -0.7, 0], [3, -1.25, -0.7, 0]]),
    rot('Head', [[0, 0.35, 0.15, 0], [1.5, 0.4, 0.2, 0], [3, 0.35, 0.15, 0]]),
    rot('Chest', [[0, 0.06, 0, 0], [3, 0.06, 0, 0]]),
  ]);
  const wave = new THREE.AnimationClip('Wave', 1.6, [
    rot('RightArm', [[0, 0, 0, -2.5], [1.6, 0, 0, -2.5]]),
    rot('RightForeArm', [[0, 0, 0, -0.4], [0.4, 0, 0, 0.3], [0.8, 0, 0, -0.4], [1.2, 0, 0, 0.3], [1.6, 0, 0, -0.4]]),
    rot('Head', [[0, 0, -0.15, 0.08], [1.6, 0, -0.15, 0.08]]),
  ]);
  return [idle, walk, work, wave];
}

/** Builds the skinned character (bind pose, facing +z) and its four clips. */
export function buildB3Technician(): { root: THREE.Group; clips: THREE.AnimationClip[] } {
  const bones = new Map<BoneName, THREE.Bone>();
  const world = new Map<BoneName, THREE.Vector3>();
  for (const [name, parent, x, y, z] of BONES) {
    const b = new THREE.Bone();
    b.name = name;
    const w = new THREE.Vector3(x, y, z);
    world.set(name, w);
    if (parent) {
      b.position.copy(w).sub(world.get(parent)!);
      bones.get(parent)!.add(b);
    } else b.position.copy(w);
    bones.set(name, b);
  }
  const order = BONES.map((b) => b[0]);
  const geos = parts().map((p) => {
    const g = (p.geo.index ? p.geo.toNonIndexed() : p.geo).deleteAttribute('uv');
    const n = g.getAttribute('position').count;
    const color = new THREE.Color(p.color);
    const colors = new Float32Array(n * 3);
    const idx = new Uint16Array(n * 4);
    const wts = new Float32Array(n * 4);
    const bi = order.indexOf(p.bone);
    for (let i = 0; i < n; i++) {
      colors.set([color.r, color.g, color.b], i * 3);
      idx[i * 4] = bi;
      wts[i * 4] = 1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
    return g;
  });
  // Indexed after the merge: shared vertices are stored once (the GLB drops from ~1 MB to a few hundred KB).
  const geometry = mergeVertices(mergeGeometries(geos, false)!);
  geometry.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'B3Technician';
  const rootBone = bones.get('Hips')!;
  mesh.add(rootBone);
  mesh.bind(new THREE.Skeleton(order.map((n) => bones.get(n)!)));
  mesh.castShadow = true;
  const root = new THREE.Group();
  root.name = 'Noor';
  root.add(mesh);
  return { root, clips: clips() };
}
