"""Lanterne solaire « Fanous » — street lantern for the boulevards, modelled from scratch in headless Blender.

One node `SolarLantern`, origin at the foot, Blender +Z up (glTF +Y), about 4.6 m tall. Materials are named for the
game library (src/world/ShadersAndMaterials.ts): RoyalMarble plinth, DarkMetal fluted column, AbbassidGold rings and
dome, ArchGlass panes, HeadlightGlow lit core, SolarPV leaves.

Run: blender -b -P scripts/blender/build_lantern.py -- out.glb   (or `python build_lantern.py out.glb` with bpy)
"""
import math
import sys

import bpy  # first: with the bpy module, bmesh only exists once bpy is loaded
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import lib  # noqa: E402

MATS = ['RoyalMarble', 'DarkMetal', 'AbbassidGold', 'ArchGlass', 'HeadlightGlow', 'SolarPV']
MARBLE, METAL, GOLD, GLASS, GLOW, PV = range(6)


def ring(r, z, n, phase=0.0):
    return [Vector((r * math.cos(phase + 2 * math.pi * i / n), r * math.sin(phase + 2 * math.pi * i / n), z)) for i in range(n)]


def lathe(bm, profile, n, mat, phase=0.0):
    """Revolve a (radius, z) profile around Z into a closed solid."""
    lib.loft(bm, [ring(max(r, 1e-4), z, n, phase) for r, z in profile], mat_index=mat)


def build():
    bm = bmesh.new()
    # Octagonal stepped marble plinth.
    lathe(bm, [(0.42, 0.0), (0.42, 0.14), (0.34, 0.16), (0.34, 0.34), (0.24, 0.38), (0.24, 0.46)], 8, MARBLE, math.pi / 8)
    # Fluted, slightly tapered column: 16 sides with alternating radii.
    col = []
    for k in range(9):
        z = 0.46 + 3.0 * k / 8
        base_r = 0.11 - 0.035 * k / 8
        col.append([Vector(((base_r * (1.0 if i % 2 == 0 else 0.86)) * math.cos(2 * math.pi * i / 16), (base_r * (1.0 if i % 2 == 0 else 0.86)) * math.sin(2 * math.pi * i / 16), z)) for i in range(16)])
    lib.loft(bm, col, mat_index=METAL)
    # Gold collars on the column and under the lantern.
    for z, r in ((0.5, 0.15), (1.9, 0.12), (3.42, 0.13)):
        lathe(bm, [(r, z - 0.04), (r, z + 0.04)], 24, GOLD)
    # Hexagonal lantern: gold frame, glass panes, lit core.
    z0, z1 = 3.46, 4.12
    lathe(bm, [(0.10, z0), (0.30, z0 + 0.06), (0.30, z0 + 0.10), (0.10, z0 + 0.10)], 6, GOLD)  # floor tray
    lathe(bm, [(0.27, z0 + 0.10), (0.30, z0 + 0.42), (0.24, z1)], 6, GLASS)  # panes (bulging hexagon)
    lathe(bm, [(0.001, z0 + 0.12), (0.12, z0 + 0.22), (0.12, z0 + 0.46), (0.001, z0 + 0.56)], 12, GLOW)  # core
    for i in range(6):  # vertical gold mullions on the hexagon's edges
        a = 2 * math.pi * i / 6
        verts = lib.box(bm, (0.0, 0.0, 0.0), (0.03, 0.03, z1 - z0 - 0.08), mat_index=GOLD)
        m = Matrix.Translation((0.285 * math.cos(a), 0.285 * math.sin(a), (z0 + z1) / 2 + 0.03))
        for v in verts:
            v.co = m @ v.co
    # Onion dome with a finial.
    dome = [(0.27, z1), (0.31, z1 + 0.06), (0.30, z1 + 0.16), (0.22, z1 + 0.27), (0.11, z1 + 0.36), (0.035, z1 + 0.43), (0.02, z1 + 0.52), (0.045, z1 + 0.55), (0.001, z1 + 0.62)]
    lathe(bm, dome, 24, GOLD)
    # Two solar "palm leaves" on gold arms, tilted south-east and south-west.
    for side in (-1, 1):
        arm = lib.box(bm, (0, 0, 0), (0.5, 0.035, 0.035), mat_index=GOLD)
        m = Matrix.Translation((side * 0.30, 0, 3.0)) @ Matrix.Rotation(side * -0.35, 4, 'Y')
        for v in arm:
            v.co = m @ v.co
        leaf = []
        for j in range(7):  # a leaf-shaped panel, wider in the middle, curling up at the tip
            t = j / 6
            w = 0.05 + 0.26 * math.sin(math.pi * t) ** 0.8
            x = side * (0.48 + 0.75 * t)
            z = 3.10 + 0.22 * t + 0.18 * t * t
            leaf.append((Vector((x, -w, z)), Vector((x, w, z))))
        lv = [(bm.verts.new(a), bm.verts.new(b)) for a, b in leaf]
        lb = [(bm.verts.new(a.co - Vector((0, 0, 0.012))), bm.verts.new(b.co - Vector((0, 0, 0.012)))) for a, b in lv]
        for (a0, b0), (a1, b1) in zip(lv, lv[1:]):  # top face, and a back face just under it (the game draws one side)
            bm.faces.new((a0, a1, b1, b0) if side > 0 else (a0, b0, b1, a1)).material_index = PV
        for (a0, b0), (a1, b1) in zip(lb, lb[1:]):
            bm.faces.new((a0, b0, b1, a1) if side > 0 else (a0, a1, b1, b0)).material_index = GOLD
        # Thin gold rim under each panel so the leaf reads from below.
        rim = lib.box(bm, (side * 0.85, 0, 3.12), (0.75, 0.02, 0.02), mat_index=GOLD)
        m = Matrix.Rotation(side * -0.32, 4, 'Y')
        for v in rim:
            v.co = Matrix.Translation((side * 0.85, 0, 3.2)) @ m @ Matrix.Translation((-side * 0.85, 0, -3.12)) @ v.co
    ob = lib.mesh_object('SolarLantern', bm, MATS)
    for poly in ob.data.polygons:  # facets on the panes, frame and plinth; smooth on round parts
        poly.use_smooth = poly.material_index in (METAL, GLOW) or (poly.material_index == GOLD and abs(poly.normal.z) < 0.95)
    return ob


def main(out):
    if out is None:
        raise SystemExit('usage: build_lantern.py -- out.glb')
    lib.reset()
    ob = build()
    print('\n'.join(lib.stats([ob])))
    lib.export_glb(out, [ob])
    print('wrote', out)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    main(argv[0] if argv else None)
