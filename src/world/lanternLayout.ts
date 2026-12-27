// Where the boulevard's solar lanterns stand: shared by the renderer (BoulevardLanterns) and the collision engine.
import { WORLD_LAYOUT } from './worldLayout';

export const LANTERN_RING_R = WORLD_LAYOUT.BOULEVARD.medianR + 0.2;
export const LANTERN_PLINTH_R = 0.42;

/** Angles (radians) of the lanterns on the median ring, skipping the four cardinal avenue crossings. */
export function lanternAngles(count = 48, clearDeg = 7): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * Math.PI * 2;
    const deg = ((a * 180) / Math.PI) % 90;
    if (deg < clearDeg || deg > 90 - clearDeg) continue;
    out.push(a);
  }
  return out;
}

export const LANTERN_ANGLES = lanternAngles();

/**
 * Lanterns on each cardinal bridge's parapets, in the bridge model's own frame (glTF: x across, y up, z along the
 * bridge). They stand where gate_and_bridge.glb had its stick-and-box lamps (removed by
 * scripts/blender/strip_materials.py), at a smaller scale so they fit the parapet.
 */
export const BRIDGE_LANTERN_SCALE = 0.62;
export const BRIDGE_LANTERN_SPOTS: [number, number, number][] = [44, 52, 60, 68, 74].flatMap((z) => [
  [-4.9, 1.49, z] as [number, number, number],
  [4.9, 1.49, z] as [number, number, number],
]);
