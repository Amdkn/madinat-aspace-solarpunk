"""Render a GLB to a PNG turntable sheet (4 views) with Cycles on the CPU, for checking an asset headless.

Run: blender -b -P scripts/blender/render_preview.py -- in.glb out.png [object names…] [--cull]\n--cull makes back faces transparent, as the game draws single-sided materials.
"""
import math
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
cull = '--cull' in argv  # back faces see-through: what three.js shows with single-sided materials
argv = [a for a in argv if a != '--cull']
src, out, only = argv[0], argv[1], set(argv[2:])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.data.objects):
    if only and o.name not in only and (o.parent is None or o.parent.name not in only):
        bpy.data.objects.remove(o)
objs = [o for o in bpy.data.objects if o.type == 'MESH']
pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
lo = Vector([min(p[i] for p in pts) for i in range(3)])
hi = Vector([max(p[i] for p in pts) for i in range(3)])
center, radius = (lo + hi) / 2, (hi - lo).length / 2

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 24
scene.cycles.use_denoising = False
if cull:
    # Back faces become fully transparent (Geometry.Backfacing mixes in a Transparent BSDF), as with three.js'
    # single-sided materials. Workbench's culling needs EGL, which a headless container may lack.
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        nt = m.node_tree
        outp = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if not outp or not outp.inputs['Surface'].links:
            continue
        shader = outp.inputs['Surface'].links[0].from_socket
        geo, mix, clear = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeMixShader'), nt.nodes.new('ShaderNodeBsdfTransparent')
        nt.links.new(geo.outputs['Backfacing'], mix.inputs['Fac'])
        nt.links.new(shader, mix.inputs[1])
        nt.links.new(clear.outputs['BSDF'], mix.inputs[2])
        nt.links.new(mix.outputs['Shader'], outp.inputs['Surface'])
scene.render.resolution_x, scene.render.resolution_y = 640, 400
scene.render.film_transparent = False
scene.world = bpy.data.worlds.new('w')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.75, 0.72, 0.66, 1)
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 4
sun.rotation_euler = (math.radians(50), 0, math.radians(35))
scene.collection.objects.link(sun)
ground = bpy.data.meshes.new('g')
ground.from_pydata([(-50, -50, lo.z), (50, -50, lo.z), (50, 50, lo.z), (-50, 50, lo.z)], [], [(0, 1, 2, 3)])
g = bpy.data.objects.new('ground', ground)
scene.collection.objects.link(g)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.lens = 50
scene.collection.objects.link(cam)
scene.camera = cam

frames = []
for k, (az, el) in enumerate([(-35, 18), (35, 18), (150, 22), (-90, 4)]):
    a, e = math.radians(az), math.radians(el)
    d = radius * 3.8
    cam.location = center + Vector((d * math.sin(a) * math.cos(e), -d * math.cos(a) * math.cos(e), d * math.sin(e)))
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    path = f'{out}.{k}.png'
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    frames.append(path)

# Paste the four frames into a 2x2 sheet.
imgs = [bpy.data.images.load(p) for p in frames]
w, h = imgs[0].size
sheet = bpy.data.images.new('sheet', w * 2, h * 2)
px = [0.0] * (w * 2 * h * 2 * 4)
for i, im in enumerate(imgs):
    src_px = list(im.pixels)
    ox, oy = (i % 2) * w, (1 - i // 2) * h
    for row in range(h):
        s = row * w * 4
        d = ((oy + row) * w * 2 + ox) * 4
        px[d:d + w * 4] = src_px[s:s + w * 4]
sheet.pixels = px
sheet.filepath_raw = out
sheet.file_format = 'PNG'
sheet.save()
print('preview', out)
