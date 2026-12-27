"""Replace named nodes of a game GLB with the nodes of the same names from another GLB, keeping everything else.

Run: blender -b -P scripts/blender/replace_in_glb.py -- target.glb parts.glb Name1 Name2 …
Materials are matched by name: a part's material that already exists in the target (e.g. CarPaint) is reused, so the
game's name-based material swap keeps working.
"""
import sys

import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
target, parts, names = argv[0], argv[1], argv[2:]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=target)
missing = [n for n in names if n not in bpy.data.objects]
if missing:
    raise SystemExit(f'not in {target}: {missing}')
for n in names:
    bpy.data.objects.remove(bpy.data.objects[n])
before = set(bpy.data.objects)
existing_mats = {m.name for m in bpy.data.materials}
bpy.ops.import_scene.gltf(filepath=parts)
for o in set(bpy.data.objects) - before:
    base = o.name.split('.')[0]
    if base not in names:
        bpy.data.objects.remove(o)
        continue
    o.name = base
    for slot in o.material_slots:
        if slot.material and slot.material.name.split('.')[0] in existing_mats:
            slot.material = bpy.data.materials[slot.material.name.split('.')[0]]
for m in list(bpy.data.materials):
    if m.users == 0:
        bpy.data.materials.remove(m)
bpy.ops.export_scene.gltf(filepath=target, export_format='GLB', export_apply=True, export_yup=True, export_image_format='NONE')
print('updated', target, sorted(o.name for o in bpy.data.objects))
