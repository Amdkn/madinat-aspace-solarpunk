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
