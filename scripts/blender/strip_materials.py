"""Delete every face of a GLB node that uses one of the given materials, keeping the rest of the file.

Used to take the old stick-and-box lamps out of `CardinalBridge` (gate_and_bridge.glb): they are the only faces with
DarkMetal or HeadlightGlow there, and BridgeLanterns puts the scripted solar lanterns in their place.

Run: blender -b -P scripts/blender/strip_materials.py -- target.glb NodeName Material1 Material2 …
"""
import sys

import bpy  # first: with the bpy module, bmesh only exists once bpy is loaded
import bmesh  # noqa: E402

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
target, node, mats = argv[0], argv[1], set(argv[2:])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=target)
ob = bpy.data.objects[node]
drop = {i for i, s in enumerate(ob.material_slots) if s.material and s.material.name.split('.')[0] in mats}
bm = bmesh.new()
bm.from_mesh(ob.data)
faces = [f for f in bm.faces if f.material_index in drop]
bmesh.ops.delete(bm, geom=faces, context='FACES')
bm.to_mesh(ob.data)
bm.free()
# Remove the now unused slots so the export carries no empty primitives.
for i in sorted(drop, reverse=True):
    ob.active_material_index = i
    with bpy.context.temp_override(object=ob, active_object=ob):
        bpy.ops.object.material_slot_remove()
print(f'{node}: removed {len(faces)} faces using {sorted(mats)}')
bpy.ops.export_scene.gltf(filepath=target, export_format='GLB', export_apply=True, export_yup=True, export_image_format='NONE')
