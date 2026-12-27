"""Tramway solaire à lévitation, modelled in headless Blender for the boulevard tram (SolarpunkArchitecture).

One node `SolarTram`, origin at the centre of the old 2.6 × 2.0 × 12 m box (the component lifts it 1.3 m), length
along glTF z (Blender -Y). A streamlined shell with a nose at both ends; faces are sorted into materials by height:
a dark glazed window band (TramGlass, opaque on purpose: a transparent band would show the empty inside), a gold
waist line, marble body, solar roof (SolarPV). Underneath, a dark maglev skid with a glowing strip.

Run: blender -b -P scripts/blender/build_tram.py -- out.glb   (or `python build_tram.py out.glb` with bpy)
"""
import math
import sys

import bpy  # first: with the bpy module, bmesh only exists once bpy is loaded
import bmesh  # noqa: E402

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import lib  # noqa: E402

lib.PALETTE['TramGlass'] = ((0.03, 0.12, 0.16, 1), 0.3, 0.08, None)
MATS = ['RoyalMarble', 'TramGlass', 'AbbassidGold', 'SolarPV', 'DarkMetal', 'HeadlightGlow']
MARBLE, GLASS, GOLD, PV, METAL, GLOW = range(6)
HALF_L, HALF_W, Z_BOT, Z_TOP = 6.0, 1.3, -0.85, 1.0


def profile(y):
    """Half width and roof height of the shell at depth y: full size mid-car, a rounded nose over the last 1.6 m."""
    end = max(HALF_L - abs(y), 0.0)
    nose = math.sin(min(end / 1.6, 1.0) * math.pi / 2) ** 0.55
    return HALF_W * (0.30 + 0.70 * nose), Z_BOT + (Z_TOP - Z_BOT) * (0.42 + 0.58 * nose)


def build():
    bm = bmesh.new()
    n_sec = 61
    sections = []
    for i in range(n_sec):
        y = HALF_L * math.sin(math.pi / 2 * (-1 + 2 * i / (n_sec - 1)))  # sections bunch up at the noses
        hw, top = profile(y)
        hh = (top - Z_BOT) / 2
        sections.append(lib.superellipse(0, Z_BOT + hh, hw, hh, n=32, p=3.0, y=y))
    lib.loft(bm, sections)
    # Sort faces by height relative to the local profile, so every band follows the curve of the noses.
    for f in bm.faces:
        c = f.calc_center_median()
        rel = (c.z - Z_BOT) / (profile(c.y)[1] - Z_BOT)
        end = HALF_L - abs(c.y)
        if end < 0.02:
            f.material_index = MARBLE  # the tiny end caps
        elif rel > 0.93 and end > 0.9:
            f.material_index = PV
        elif 0.56 < rel < 0.86:
            f.material_index = GLASS  # side window band, wrapping round both noses as a windscreen
        elif 0.46 < rel < 0.51:
            f.material_index = GOLD
        else:
            f.material_index = MARBLE
    # Maglev skid and its glowing strip.
    lib.box(bm, (0, 0, Z_BOT - 0.12), (1.5, 2 * HALF_L - 2.2, 0.24), mat_index=METAL)
    lib.box(bm, (0, 0, Z_BOT - 0.25), (1.1, 2 * HALF_L - 2.6, 0.03), mat_index=GLOW)
    ob = lib.mesh_object('SolarTram', bm, MATS)
    sub = ob.modifiers.new('sub', 'SUBSURF')
    sub.levels = sub.render_levels = 1
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):
        bpy.ops.object.modifier_apply(modifier='sub')
    ob.data.shade_smooth()
    return ob


def main(out):
    if out is None:
        raise SystemExit('usage: build_tram.py -- out.glb')
    lib.reset()
    ob = build()
    print('\n'.join(lib.stats([ob])))
    lib.export_glb(out, [ob])
    print('wrote', out)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    main(argv[0] if argv else None)
