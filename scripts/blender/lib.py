"""Shared helpers for the headless Blender asset scripts (Blender 4.2, `bpy` module or `blender -b -P`).

Materials are named after the game's material library (src/world/ShadersAndMaterials.ts,
`getSolarpunkMaterialLibrary`): the game swaps each glTF material for its own by name, so an asset only needs the
right names; the colours set here are what Blender previews and any viewer without the game show.
"""
import math

import bpy  # first: with the bpy module, bmesh only exists once bpy is loaded
import bmesh  # noqa: E402
from mathutils import Vector

# name -> (base colour RGBA, metallic, roughness, emission RGB or None)
PALETTE = {
    'CarPaint': ((0.90, 0.62, 0.17, 1), 0.8, 0.18, None),
    'ArchGlass': ((0.55, 0.80, 0.85, 1), 0.1, 0.05, None),
    'SolarPV': ((0.03, 0.07, 0.16, 1), 0.4, 0.25, None),
    'DarkMetal': ((0.07, 0.08, 0.09, 1), 0.7, 0.4, None),
    'AbbassidGold': ((0.83, 0.62, 0.22, 1), 1.0, 0.25, None),
    'TireRubber': ((0.04, 0.04, 0.04, 1), 0.0, 0.8, None),
    'HeadlightGlow': ((1.0, 0.97, 0.85, 1), 0.0, 0.3, (1.0, 0.95, 0.8)),
    'TaillightGlow': ((0.9, 0.12, 0.08, 1), 0.0, 0.3, (1.0, 0.15, 0.05)),
    'RoyalMarble': ((0.93, 0.90, 0.84, 1), 0.0, 0.35, None),
    'WarmCedar': ((0.45, 0.27, 0.14, 1), 0.0, 0.6, None),
    'TurquoiseWater': ((0.08, 0.6, 0.62, 1), 0.0, 0.1, None),
}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    base, metal, rough, emit = PALETTE[name]
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = base
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    if name == 'ArchGlass':
        p.inputs['Alpha'].default_value = 0.45
        m.blend_method = 'BLEND'
    if emit:
        p.inputs['Emission Color'].default_value = (*emit, 1)
        p.inputs['Emission Strength'].default_value = 4.0
    return m


def mesh_object(name, bm, mats, smooth=True, parent=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for mname in mats:
        me.materials.append(material(mname))
    if smooth:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if parent:
        ob.parent = parent
    return ob


def loft(bm, sections, mat_index=0, cap=True):
    """Bridge closed rings of equal vertex count (lists of Vector) into a skin; caps the two ends."""
    rings = [[bm.verts.new(v) for v in ring] for ring in sections]
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            f = bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
            f.material_index = mat_index
    if cap:
        for ring, rev in ((rings[0], True), (rings[-1], False)):
            f = bm.faces.new(list(reversed(ring)) if rev else ring)
            f.material_index = mat_index
    return rings


def superellipse(cx, cz, half_w, half_h, n=24, p=4.0, y=0.0, z_floor=None):
    """A rounded-rectangle ring in the XZ plane at depth y (|x/a|^p + |z/b|^p = 1); z_floor flattens the bottom."""
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        c, s = math.cos(t), math.sin(t)
        x = cx + half_w * math.copysign(abs(c) ** (2 / p), c)
        z = cz + half_h * math.copysign(abs(s) ** (2 / p), s)
        if z_floor is not None:
            z = max(z, z_floor)
        pts.append(Vector((x, y, z)))
    return pts


def box(bm, center, size, mat_index=0):
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r['verts']:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + Vector(center)
    for f in {f for v in r['verts'] for f in v.link_faces}:
        f.material_index = mat_index
    return r['verts']


def cylinder(bm, center, radius, depth, axis='Z', segments=24, mat_index=0, radius2=None):
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius2 if radius2 is not None else radius, depth=depth)
    rot = {'Z': None, 'X': ('Y', math.pi / 2), 'Y': ('X', math.pi / 2)}[axis]
    from mathutils import Matrix

    m = Matrix.Rotation(rot[1], 4, rot[0]) if rot else Matrix.Identity(4)
    for v in r['verts']:
        v.co = m @ v.co + Vector(center)
    for f in {f for v in r['verts'] for f in v.link_faces}:
        f.material_index = mat_index
    return r['verts']


def export_glb(path, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
        for c in o.children_recursive:
            c.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials='EXPORT',
        export_image_format='NONE',
    )


def stats(objects):
    out = []
    for o in objects:
        if o.type == 'MESH':
            dg = bpy.context.evaluated_depsgraph_get()
            me = o.evaluated_get(dg).to_mesh()
            out.append(f'{o.name}: {len(me.vertices)} verts, {len(me.polygons)} faces')
    return out
