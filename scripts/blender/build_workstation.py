"""Poste de travail Cubefarm (bureau + fauteuil), modelled in headless Blender for CubeFarmWorkstation.

It replaces the desk's box tabletop, modesty panel and four cylinder legs, and the chair's 5-star base, column, box
seat, box backrest and armrests (about 21 meshes) with six meshes, one per material, so each workstation costs fewer
draw calls. The monitor, its live terminal screen, keyboard and props stay in the component.

Nodes (glTF frame of the component: x across, y up, z towards the chair; the desk at the origin, the chair's own
origin at the foot of its column, which the component places at z = 0.76):
  Desk_Wood, Desk_Panel, Desk_Steel     — tabletop / modesty panel and edge band / sled legs and cable tray
  Chair_Fabric, Chair_Steel, Chair_Ink  — seat and backrest / base, column, spine, arm posts / casters and arm pads
Material names are the node suffixes; the component paints them (Fabric takes the agent's jacket colour).

Run: blender -b -P scripts/blender/build_workstation.py -- out.glb   (or `python build_workstation.py out.glb`)
"""
import math
import sys

import bpy  # first: with the bpy module, bmesh only exists once bpy is loaded
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import lib  # noqa: E402

# Preview colours only; the game repaints every part.
lib.PALETTE.update({
    'Wood': ((0.87, 0.66, 0.41, 1), 0.0, 0.6, None),
    'Panel': ((0.77, 0.54, 0.29, 1), 0.0, 0.6, None),
    'Steel': ((0.28, 0.33, 0.41, 1), 0.6, 0.4, None),
    'Fabric': ((0.05, 0.58, 0.53, 1), 0.0, 0.8, None),
    'Ink': ((0.12, 0.11, 0.17, 1), 0.0, 0.6, None),
})


def g2b(x, y, z):
    """Component (glTF) coordinates to Blender: glTF z points to the chair, Blender -Y."""
    return Vector((x, -z, y))


def gbox(bm, center, size, mat_index=0):
    """A box given in component (glTF) coordinates: centre and size as (across, up, towards the chair)."""
    return lib.box(bm, g2b(*center), (size[0], size[2], size[1]), mat_index=mat_index)


def rounded_rect(cx, cy, hw, hd, r, z, n_corner=6):
    """Rounded rectangle ring in the XY plane (Blender), counter-clockwise seen from +Z."""
    pts = []
    corners = [(hw - r, hd - r, 0), (-(hw - r), hd - r, math.pi / 2), (-(hw - r), -(hd - r), math.pi), (hw - r, -(hd - r), 1.5 * math.pi)]
    for ox, oy, a0 in corners:
        for k in range(n_corner + 1):
            a = a0 + (math.pi / 2) * k / n_corner
            pts.append(Vector((cx + ox + r * math.cos(a), cy + oy + r * math.sin(a), z)))
    return pts


def slab(bm, cx, cy, hw, hd, r, z0, z1, bevel=0.012, bend=0.0):
    """A rounded slab with a soft bevel on both edges; bend curls it around Z (positive: edges towards +Y)."""
    rings = [
        rounded_rect(cx, cy, hw - bevel, hd - bevel, max(r - bevel, 0.005), z0),
        rounded_rect(cx, cy, hw, hd, r, z0 + bevel),
        rounded_rect(cx, cy, hw, hd, r, z1 - bevel),
        rounded_rect(cx, cy, hw - bevel, hd - bevel, max(r - bevel, 0.005), z1),
    ]
    if bend:
        for ring in rings:
            for v in ring:
                v.y += bend * ((v.x - cx) / hw) ** 2
    lib.loft(bm, rings, mat_index=0)


def part(name, build, smooth=True):
    bm = bmesh.new()
    build(bm)
    return lib.mesh_object(name, bm, [name.split('_')[1]], smooth=smooth)


def transform(verts, m):
    for v in verts:
        v.co = m @ v.co


# ---------------------------------------------------------------- desk
def desk_wood(bm):
    slab(bm, 0, 0, 1.05, 0.5, 0.07, 0.7075, 0.7725, bevel=0.014)


def desk_panel(bm):
    gbox(bm, (0, 0.54, -0.44), (1.82, 0.34, 0.03))
    # Darker edge band under the tabletop, front and sides.
    gbox(bm, (0, 0.695, 0.47), (1.96, 0.03, 0.03))


def desk_steel(bm):
    for sx in (-0.94, 0.94):
        for sz in (-0.41, 0.41):  # tapered posts
            lib.cylinder(bm, g2b(sx, 0.35, sz), 0.026, 0.70, axis='Z', segments=12, radius2=0.032)
        gbox(bm, (sx, 0.018, 0), (0.06, 0.036, 0.92))  # floor runner (sled)
        gbox(bm, (sx, 0.69, 0), (0.05, 0.03, 0.86))  # top rail
    gbox(bm, (0, 0.66, -0.25), (1.6, 0.05, 0.18))  # cable tray


# ---------------------------------------------------------------- chair (origin at the foot of the column)
def chair_fabric(bm):
    # Seat cushion, slightly dished, and a curved, reclined backrest.
    slab(bm, 0, 0, 0.28, 0.26, 0.09, 0.415, 0.505, bevel=0.03)
    back = bmesh.new()
    slab(back, 0, 0, 0.26, 0.04, 0.035, 0.0, 0.54, bevel=0.018, bend=-0.06)
    m = Matrix.Translation(g2b(0, 0.50, 0.25)) @ Matrix.Rotation(-0.12, 4, 'X')
    for v in back.verts:
        v.co = m @ v.co
    me = bpy.data.meshes.new('tmp')
    back.to_mesh(me)
    back.free()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def chair_steel(bm):
    for i in range(5):  # star base: tapered arms
        a = 2 * math.pi * i / 5
        vs = lib.box(bm, (0, 0.14, 0.055), (0.05, 0.28, 0.035))
        transform(vs, Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(-0.08, 4, 'X'))
    lib.cylinder(bm, (0, 0, 0.065), 0.07, 0.05, axis='Z', segments=16)  # hub
    lib.cylinder(bm, (0, 0, 0.24), 0.034, 0.36, axis='Z', segments=12)  # gas column
    lib.box(bm, (0, 0, 0.40), (0.30, 0.26, 0.03))  # seat plate
    spine = lib.box(bm, (0, 0, 0), (0.06, 0.03, 0.34))  # back spine
    transform(spine, Matrix.Translation(g2b(0, 0.55, 0.26)) @ Matrix.Rotation(-0.12, 4, 'X'))
    for sx in (-0.29, 0.29):
        gbox(bm, (sx, 0.50, 0.05), (0.03, 0.16, 0.03))  # arm posts
        gbox(bm, (sx, 0.44, 0.05), (0.03, 0.10, 0.03))


def chair_ink(bm):
    for i in range(5):  # casters
        a = 2 * math.pi * i / 5
        # the arms point along +Y turned by a about Z; each caster sits at an arm's tip
        lib.cylinder(bm, (-0.25 * math.sin(a), 0.25 * math.cos(a), 0.03), 0.03, 0.035, axis='X', segments=12)
    for sx in (-0.29, 0.29):
        slab(bm, sx, -0.02, 0.035, 0.17, 0.03, 0.585, 0.615, bevel=0.008)  # arm pads


def main(out):
    if out is None:
        raise SystemExit('usage: build_workstation.py -- out.glb')
    lib.reset()
    objs = [
        part('Desk_Wood', desk_wood),
        part('Desk_Panel', desk_panel, smooth=False),
        part('Desk_Steel', desk_steel),
        part('Chair_Fabric', chair_fabric),
        part('Chair_Steel', chair_steel),
        part('Chair_Ink', chair_ink),
    ]
    for o in objs:
        if o.name.startswith('Chair_'):
            o.location = g2b(0, 0, 0.76)  # where the component puts the chair; the game uses the geometry only
    print('\n'.join(lib.stats(objs)))
    lib.export_glb(out, objs)
    print('wrote', out)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    main(argv[0] if argv else None)
