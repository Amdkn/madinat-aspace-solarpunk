"""Abra solaire — the lagoon boat, modelled in headless Blender. Replaces `Boat` in vehicles_and_flora.glb.

Same contract as the old node: one mesh `Boat`, bow towards Blender -Y (glTF +Z), waterline at z = 0, footprint
x ±1.22, y -2.6..2.3, height ≤ 1.5. Materials from the game library: RoyalMarble hull, WarmCedar deck and benches,
AbbassidGold gunwale and posts, ArchGlass cabin, SolarPV canopy.

Run: blender -b -P scripts/blender/build_boat.py -- out.glb   (or `python build_boat.py out.glb` with bpy)
"""
import math
import sys

import bpy  # first: with the bpy module, bmesh only exists once bpy is loaded
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import lib  # noqa: E402

MATS = ['RoyalMarble', 'WarmCedar', 'AbbassidGold', 'ArchGlass', 'SolarPV']
MARBLE, CEDAR, GOLD, GLASS, PV = range(5)
BOW, STERN, HALF_B = -2.6, 2.3, 1.18


def beam(y):
    """Half beam at y: a fine bow, full amidships, a slightly narrower transom."""
    u = (y - BOW) / (STERN - BOW)
    return HALF_B * (math.sin(math.pi * min(u * 1.35, 1.0) / 2) ** 0.9) * (1 - 0.18 * max(0.0, (u - 0.75) / 0.25) ** 2)


def sheer(y):
    """Gunwale height: the bow rises, a gentle dip amidships."""
    u = (y - BOW) / (STERN - BOW)
    return 0.62 + 0.30 * (1 - u) ** 3 + 0.04 * (u - 0.5) ** 2


def hull(bm):
    """Hull as a loft of U-shaped sections from the gunwale down to a shallow V keel, closed by the deck."""
    n = 30
    secs = []
    for i in range(n):
        y = BOW + (STERN - BOW) * (0.002 + 0.998 * i / (n - 1))
        hb, top = max(beam(y), 0.03), sheer(y)
        keel = 0.02 + 0.06 * (1 - (y - BOW) / (STERN - BOW))
        ring = []
        for k in range(13):  # starboard gunwale -> keel -> port gunwale
            a = math.pi * k / 12
            x = hb * math.cos(a)
            depth = math.sin(a) ** 0.6
            z = top - (top - keel) * depth
            ring.append(Vector((x, y, z)))
        secs.append(ring)
    rows = [[bm.verts.new(v) for v in r] for r in secs]
    for a, b in zip(rows, rows[1:]):
        for k in range(12):
            bm.faces.new((a[k], a[k + 1], b[k + 1], b[k])).material_index = MARBLE
    # Deck: a cedar skin just below the gunwale, bridging both sides; transom closed in marble.
    deck = [[bm.verts.new(Vector((r[0].co.x * 0.96, r[0].co.y, r[0].co.z - 0.08))), bm.verts.new(Vector((r[12].co.x * 0.96, r[12].co.y, r[12].co.z - 0.08)))] for r in rows]
    for a, b in zip(deck, deck[1:]):
        bm.faces.new((a[0], b[0], b[1], a[1])).material_index = CEDAR
    bm.faces.new(list(reversed(rows[-1]))).material_index = MARBLE
    # Gold gunwale rail along both sides: a continuous capping strip (top and outer face) following the sheer.
    for k, side in ((0, 1.0), (12, -1.0)):
        strip = []
        for r in rows:
            g = r[k].co
            strip.append([bm.verts.new(Vector((g.x - side * 0.05, g.y, g.z + 0.045))), bm.verts.new(Vector((g.x + side * 0.015, g.y, g.z + 0.045))), bm.verts.new(Vector((g.x + side * 0.015, g.y, g.z - 0.03)))])
        for a, b in zip(strip, strip[1:]):
            for j in range(2):  # both windings: a thin strip is seen from every side
                bm.faces.new((a[j], b[j], b[j + 1], a[j + 1])).material_index = GOLD
                dup = [bm.verts.new(v.co) for v in (a[j], a[j + 1], b[j + 1], b[j])]
                bm.faces.new(dup).material_index = GOLD


def fittings(bm):
    # Two cedar benches, a small rounded glass cabin at the stern, a curved solar canopy on four gold posts.
    for y in (-0.2, 0.55):
        lib.box(bm, (0, y, sheer(y) - 0.02), (1.5, 0.32, 0.08), mat_index=CEDAR)
    cabin = [lib.superellipse(0, 0.95, 0.62, 0.32, n=20, p=3.0, y=y, z_floor=0.6) for y in (1.15, 1.35, 1.75, 1.95)]
    for ring in cabin:
        for v in ring:
            v.x, v.y, v.z = v.x, v.y, v.z
    lib.loft(bm, cabin, mat_index=GLASS)
    for x in (-0.85, 0.85):
        for y in (-0.55, 1.0):
            lib.cylinder(bm, (x, y, 1.0), 0.03, 0.75, axis='Z', segments=10, mat_index=GOLD)
    canopy = []
    for j in range(9):
        y = -0.75 + 1.95 * j / 8
        canopy.append([Vector((x, y, 1.40 - 0.10 * (x / 1.0) ** 2 + 0.03 * math.sin(math.pi * j / 8))) for x in (-1.0, -0.5, 0.0, 0.5, 1.0)])
    top = [[bm.verts.new(v) for v in r] for r in canopy]
    bot = [[bm.verts.new(v - Vector((0, 0, 0.03))) for v in r] for r in canopy]
    for a, b in zip(top, top[1:]):
        for k in range(4):
            bm.faces.new((a[k], b[k], b[k + 1], a[k + 1])).material_index = PV
    for a, b in zip(bot, bot[1:]):
        for k in range(4):
            bm.faces.new((a[k], a[k + 1], b[k + 1], b[k])).material_index = GOLD


def orient(bm, shell):
    """The game draws one side of each face (Blender renders both), so every face must point out of the boat.

    Hull, deck and transom form one closed shell: recalc_face_normals points it outwards. Sheets get explicit rules:
    the canopy's PV skin up and its gold lining down; the gunwale strips are double-sided. Boxes, the
    cabin and the posts come out of lib already facing outwards.
    """
    bm.normal_update()  # faces.new does not compute normals
    bmesh.ops.recalc_face_normals(bm, faces=[f for f in shell if f.calc_area() > 0])
    bm.normal_update()
    for f in bm.faces:
        if f in shell:  # (a Python set: bmesh ops overwrite face tags)
            continue
        n, c = f.normal, f.calc_center_median()
        if f.material_index == PV and n.z < 0:
            f.normal_flip()
        elif f.material_index == GOLD and c.z > 1.3 and n.z > 0 and len(f.verts) == 4 and abs(n.z) > 0.9 and abs(c.x) <= 1.0:
            f.normal_flip()  # canopy lining faces down


def main(out):
    if out is None:
        raise SystemExit('usage: build_boat.py -- out.glb')
    lib.reset()
    bm = bmesh.new()
    hull(bm)
    shell = {f for f in bm.faces if f.material_index in (MARBLE, CEDAR)}  # the closed hull (rails are GOLD)
    fittings(bm)
    orient(bm, shell)
    ob = lib.mesh_object('Boat', bm, MATS)
    print('\n'.join(lib.stats([ob])))
    lib.export_glb(out, [ob])
    print('wrote', out)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    main(argv[0] if argv else None)
