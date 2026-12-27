// Solar lanterns « Fanous » along the boulevard median (Ring 3). The model is built in headless Blender by
// scripts/blender/build_lantern.py; its material names map onto the game's library through applySolarpunkMaterials.
// The lanterns are static, so StaticOptimizer merges them by material into a few draw calls.
import React, { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { applySolarpunkMaterials } from './ShadersAndMaterials';
import { LANTERN_ANGLES, LANTERN_RING_R } from './lanternLayout';

useGLTF.preload('/models/solar_lantern.glb');

export const BoulevardLanterns: React.FC = () => {
  const { scene } = useGLTF('/models/solar_lantern.glb');
  const lanterns = useMemo(() => {
    const proto = scene.getObjectByName('SolarLantern');
    if (!proto) return [];
    const r = LANTERN_RING_R;
    return LANTERN_ANGLES.map((a) => {
      const o = applySolarpunkMaterials(proto.clone(true));
      o.position.set(Math.cos(a) * r, 0.09, Math.sin(a) * r);
      o.rotation.set(0, -a - Math.PI / 2, 0); // solar leaves along the road, facing both lanes
      o.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) c.castShadow = true;
      });
      return o;
    });
  }, [scene]);
  return (
    <group name="BoulevardLanterns">
      {lanterns.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
    </group>
  );
};
