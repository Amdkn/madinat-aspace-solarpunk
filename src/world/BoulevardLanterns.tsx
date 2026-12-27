// Solar lanterns « Fanous »: 40 on the boulevard median (Ring 3) and 10 on each cardinal bridge's parapets. The
// model is built in headless Blender by scripts/blender/build_lantern.py; its material names map onto the game's
// library through applySolarpunkMaterials. All 80 are drawn as one InstancedMesh per material, so the whole set costs
// a handful of draw calls wherever the camera is.
import React, { useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { applySolarpunkMaterials } from './ShadersAndMaterials';
import { BRIDGE_LANTERN_SCALE, BRIDGE_LANTERN_SPOTS, LANTERN_ANGLES, LANTERN_RING_R } from './lanternLayout';

useGLTF.preload('/models/solar_lantern.glb');

/** World matrices of every lantern: median ring first, then the four bridges. */
export function lanternMatrices(): THREE.Matrix4[] {
  const out: THREE.Matrix4[] = [];
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const a of LANTERN_ANGLES) {
    q.setFromAxisAngle(up, -a - Math.PI / 2); // solar leaves along the road, facing both lanes
    out.push(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * LANTERN_RING_R, 0.09, Math.sin(a) * LANTERN_RING_R), q.clone(), new THREE.Vector3(1, 1, 1)));
  }
  const local = new THREE.Matrix4();
  for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const bridge = new THREE.Matrix4().makeRotationY(rot);
    for (const [x, y, z] of BRIDGE_LANTERN_SPOTS) {
      q.setFromAxisAngle(up, Math.PI / 2); // leaves along the bridge
      local.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3().setScalar(BRIDGE_LANTERN_SCALE));
      out.push(bridge.clone().multiply(local));
    }
  }
  return out;
}

export const BoulevardLanterns: React.FC = () => {
  const { scene } = useGLTF('/models/solar_lantern.glb');
  const meshes = useMemo(() => {
    const proto = scene.getObjectByName('SolarLantern');
    if (!proto) return [];
    const root = applySolarpunkMaterials(proto.clone(true));
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const placements = lanternMatrices();
    const parts: THREE.InstancedMesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const partLocal = inv.clone().multiply(m.matrixWorld); // the part's offset inside one lantern
      const inst = new THREE.InstancedMesh(m.geometry, m.material, placements.length);
      placements.forEach((p, i) => inst.setMatrixAt(i, p.clone().multiply(partLocal)));
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.name = `SolarLanterns:${(Array.isArray(m.material) ? m.material[0] : m.material).name}`;
      parts.push(inst);
    });
    return parts;
  }, [scene]);
  useEffect(() => () => meshes.forEach((m) => m.dispose()), [meshes]);
  return (
    <group name="SolarLanterns">
      {meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </group>
  );
};
