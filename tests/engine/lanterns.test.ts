import { describe, expect, it } from 'vitest';
import { resolveExteriorCollisions } from '../../src/world/CollisionEngine';
import { LANTERN_ANGLES, LANTERN_RING_R, lanternAngles } from '../../src/world/lanternLayout';

describe('boulevard lanterns', () => {
  it('leaves the four avenue crossings free', () => {
    expect(LANTERN_ANGLES.length).toBe(40);
    for (const a of LANTERN_ANGLES) {
      const deg = ((a * 180) / Math.PI) % 90;
      expect(deg).toBeGreaterThan(7);
      expect(deg).toBeLessThan(83);
    }
    expect(lanternAngles(8, 0).length).toBe(8);
  });

  it('stops a walker at a lantern plinth', () => {
    const a = LANTERN_ANGLES[0];
    const [cx, cz] = [Math.cos(a) * LANTERN_RING_R, Math.sin(a) * LANTERN_RING_R];
    const [x, z] = resolveExteriorCollisions(cx + 0.1, cz, 0.35, 0.44, 'onFoot', [], null, [], []);
    expect(Math.hypot(x - cx, z - cz)).toBeGreaterThanOrEqual(0.42 + 0.44 - 1e-6);
  });
});
