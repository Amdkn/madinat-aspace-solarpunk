"""Supercar solaire « Al-Mansur GT », modelled from scratch in headless Blender.

It replaces the 288-vertex `Supercar` and its four wheels inside public/models/vehicles_and_flora.glb, keeping the
contract the game relies on (src/world/SolarpunkArchitecture.tsx traffic, src/world/PlayerAndVehicles.tsx driving):
  - node `Supercar` (body) and nodes `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`, each wheel's origin at its axle;
  - Blender axes: nose towards -Y, up +Z (glTF: nose +Z, up +Y); footprint x ±0.96, y ±2.26, z 0..1.2;
  - materials named for the game library: CarPaint (recoloured per car), ArchGlass, SolarPV, DarkMetal,
    HeadlightGlow, TaillightGlow on the body (the same six as before); AbbassidGold, TireRubber on the wheels.

Run: blender -b -P scripts/blender/build_supercar.py -- out.glb   (or `python build_supercar.py out.glb` with bpy)
"""
import math
import sys

import bpy  # first: with the bpy module, bmesh only exists once bpy is loaded
import bmesh  # noqa: E402
from mathutils import Vector

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import lib  # noqa: E402

WHEELS = {'Wheel_FL': (-0.86, -1.30), 'Wheel_FR': (0.86, -1.30), 'Wheel_RL': (-0.86, 1.26), 'Wheel_RR': (0.86, 1.26)}
WHEEL_R = 0.36
Z_BOTTOM = 0.24


def smoothstep(a, b, t):
    t = min(max((t - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def body_profile(y):
    """Half width and top height of the lower body at depth y (front -2.26 → rear 2.26)."""
    u = (y + 2.26) / 4.52
    half_w = 0.70 + 0.24 * smoothstep(0.0, 0.22, u) - 0.06 * smoothstep(0.85, 1.0, u)
    top = 0.46 + 0.28 * smoothstep(0.0, 0.36, u) + 0.08 * smoothstep(0.55, 0.92, u)
    return half_w, top


def build_body():
    bm = bmesh.new()
    ys = [-2.26 + 4.52 * i / 22 for i in range(23)]
    sections = []
    for y in ys:
        hw, top = body_profile(y)
        end = min(abs(y + 2.26), abs(y - 2.26))
        shrink = 1.0 if end > 0.12 else 0.82 + 1.5 * end  # round the nose and the tail
        sections.append(lib.superellipse(0, (Z_BOTTOM + top) / 2, hw * shrink, (top - Z_BOTTOM) / 2 * shrink, n=28, p=3.2, y=y))
    lib.loft(bm, sections, mat_index=0)
    body = lib.mesh_object('Supercar', bm, ['CarPaint', 'ArchGlass', 'SolarPV', 'DarkMetal', 'HeadlightGlow', 'TaillightGlow'])
    sub = body.modifiers.new('sub', 'SUBSURF')
    sub.levels = sub.render_levels = 1
    # Wheel arches: cut the body with one cylinder per wheel, a little larger than the tyre.
    cutters = []
    for name, (x, y) in WHEELS.items():
        cb = bmesh.new()
        lib.cylinder(cb, (math.copysign(0.95, x), y, WHEEL_R), WHEEL_R + 0.07, 0.5, axis='X', segments=40)
        c = lib.mesh_object('cut_' + name, cb, [], smooth=False)
        c.hide_render = True
        cutters.append(c)
        m = body.modifiers.new('arch_' + name, 'BOOLEAN')
        m.object = c
        m.operation = 'DIFFERENCE'
        m.solver = 'EXACT'
    with bpy.context.temp_override(object=body, active_object=body, selected_objects=[body]):
        for m in list(body.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
    for c in cutters:
        bpy.data.objects.remove(c)

    # Everything else is part of the same `Supercar` mesh, on its own material slot.
    bm = bmesh.new()
    bm.from_mesh(body.data)
    # Glass canopy (teardrop greenhouse) seated on the body.
    cabin = []
    for i in range(15):
        y = -0.95 + 2.15 * i / 14
        u = i / 14
        hw = 0.50 + 0.18 * math.sin(math.pi * min(1.0, u * 1.25))
        hh = 0.08 + 0.34 * math.sin(math.pi * (0.06 + 0.86 * u)) ** 0.6
        base = body_profile(y)[1] - 0.03
        cabin.append(lib.superellipse(0, base, hw, hh, n=24, p=2.4, y=y, z_floor=base - 0.02))
    lib.loft(bm, cabin, mat_index=1)
    # Solar roof: a curved PV skin just above the canopy crown.
    roof = []
    for i in range(9):
        y = -0.35 + 1.15 * i / 8
        u = (y + 0.95) / 2.15
        hh = 0.08 + 0.34 * math.sin(math.pi * (0.06 + 0.86 * u)) ** 0.6
        base = body_profile(y)[1] - 0.03
        crown = base + hh + 0.012
        ring = [Vector((x, y, crown - 0.55 * x * x)) for x in (-0.42, -0.21, 0.0, 0.21, 0.42)]
        roof.append(ring)
    rv = [[bm.verts.new(v) for v in r] for r in roof]
    for a, b in zip(rv, rv[1:]):
        for j in range(4):
            bm.faces.new((a[j], b[j], b[j + 1], a[j + 1])).material_index = 2
    # Light blades front and rear, a dark chrome waistline and side skirts. The body keeps the old model's six
    # materials: every extra one is a draw call per moving car (traffic is never merged).
    lib.box(bm, (0, -2.25, 0.36), (0.95, 0.07, 0.05), mat_index=4)
    lib.box(bm, (0, 2.255, 0.58), (1.15, 0.07, 0.05), mat_index=5)
    for s in (-1, 1):
        lib.box(bm, (s * 0.925, 0.0, 0.62), (0.03, 3.2, 0.025), mat_index=3)  # dark chrome waistline
        lib.box(bm, (s * 0.86, -0.02, 0.27), (0.12, 1.75, 0.08), mat_index=3)
    lib.box(bm, (0, 2.05, 0.30), (1.40, 0.35, 0.10), mat_index=3)  # rear diffuser
    bm.to_mesh(body.data)
    bm.free()
    body.data.shade_smooth()
    return body


def build_wheel(name, x, y):
    bm = bmesh.new()
    side = math.copysign(1, x)
    lib.cylinder(bm, (0, 0, 0), WHEEL_R, 0.26, axis='X', segments=36, mat_index=1)  # tyre
    lib.cylinder(bm, (side * 0.012, 0, 0), WHEEL_R * 0.66, 0.255, axis='X', segments=36, mat_index=0)  # gold rim
    lib.cylinder(bm, (side * 0.135, 0, 0), 0.06, 0.02, axis='X', segments=16, mat_index=0)  # hub cap
    # Five turbine spokes, slightly twisted, standing proud of the rim.
    from mathutils import Matrix

    for k in range(5):
        verts = lib.box(bm, (side * 0.13, 0, WHEEL_R * 0.36), (0.025, 0.07, WHEEL_R * 0.6), mat_index=0)
        rot = Matrix.Rotation(2 * math.pi * k / 5, 4, 'X') @ Matrix.Rotation(0.25, 4, 'Z')
        for v in verts:
            v.co = rot @ v.co
    ob = lib.mesh_object(name, bm, ['AbbassidGold', 'TireRubber'])
    ob.location = (x, y, WHEEL_R)
    return ob


def main(out):
    if out is None:
        raise SystemExit('usage: build_supercar.py -- out.glb')
    lib.reset()
    objs = [build_body()] + [build_wheel(n, *p) for n, p in WHEELS.items()]
    print('\n'.join(lib.stats(objs)))
    lib.export_glb(out, objs)
    print('wrote', out)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    main(argv[0] if argv else None)
