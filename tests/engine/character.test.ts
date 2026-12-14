import { describe, expect, it } from 'vitest';
import { buildB3Technician } from '../../src/characters/b3Technician';

describe('character pipeline (model → rig → motion)', () => {
  it('builds one skinned mesh on an 18-bone skeleton with four valid clips', () => {
    const { root, clips } = buildB3Technician();
    const skinned: { skeleton: { bones: unknown[] } }[] = [];
    root.traverse((o) => {
      if ((o as { isSkinnedMesh?: boolean }).isSkinnedMesh) skinned.push(o as never);
    });
    expect(skinned).toHaveLength(1);
    expect(skinned[0].skeleton.bones).toHaveLength(18);
    expect(clips.map((c) => c.name)).toEqual(['Idle', 'Walk', 'Work', 'Wave']);
    for (const c of clips) expect(c.validate()).toBe(true);
  });
});
