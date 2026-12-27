"""NISAR, on a clear background: 12 m gold mesh reflector on a 9 m boom, body in gold foil, two solar wings.
Proportions follow the published spacecraft; the details are simplified."""
from kit import *

reset(1300, 760, samples=150, exposure=0.0, view='Filmic', look='High Contrast')
world((0.16, 0.22, 0.36), 0.9)
sun(34, -118, 5.6, (1.0, 0.94, 0.84), 0.6)
area((-6, -3, -14), (0, 0, 0), 14, 900, (0.35, 0.6, 1.0))  # light from the Earth below
area((16, 12, 10), (3, 0, 3), 7, 2600, (0.75, 0.86, 1.0))  # rim
area((-10, -16, 12), (3, 0, 3), 12, 2400, (1.0, 0.86, 0.62))  # a broad glow for the gold to mirror
area((10, -18, -6), (6, 0, 4), 10, 1500, (1.0, 0.80, 0.52))

foil = mat('foil', (0.95, 0.42, 0.05), 0.22, 1.0)
n = bump(foil, 4.2, 0.9, 3, 'ShaderNodeTexVoronoi')
white = mat('white', (0.86, 0.88, 0.92), 0.35, 0.1)
dark = mat('dark', (0.05, 0.055, 0.07), 0.4, 0.6)
gold = mat('rib', (1.0, 0.66, 0.22), 0.25, 1.0)
cell = mat('cell', (0.012, 0.022, 0.10), 0.12, 0.55, spec=0.9)
silver = mat('silver', (0.75, 0.78, 0.82), 0.22, 1.0)

# the mesh: a paraboloid that lets some light through
mesh_m = bpy.data.materials.new('mesh'); mesh_m.use_nodes = True
t = mesh_m.node_tree; p = t.nodes['Principled BSDF']
p.inputs['Base Color'].default_value = (0.95, 0.46, 0.09, 1); p.inputs['Metallic'].default_value = 0.8; p.inputs['Roughness'].default_value = 0.42
p.inputs['Emission Color'].default_value = (1.0, 0.42, 0.06, 1); p.inputs['Emission Strength'].default_value = 0.16
tr = t.nodes.new('ShaderNodeBsdfTransparent'); mx = t.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = 0.74
t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(p.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], t.nodes['Material Output'].inputs[0])

R = 6.0
def para(r, a): return Vector((r * math.cos(a), r * math.sin(a), 0.030 * r * r))
rings, seg = 18, 72
verts = [para(0.001, 0)] + [para(R * i / rings, 2 * math.pi * j / seg) for i in range(1, rings + 1) for j in range(seg)]
faces = [(0, 1 + j, 1 + (j + 1) % seg) for j in range(seg)] + [(1 + (i - 1) * seg + j, 1 + i * seg + j, 1 + i * seg + (j + 1) % seg, 1 + (i - 1) * seg + (j + 1) % seg) for i in range(1, rings) for j in range(seg)]
parts = [mesh('dish', verts, faces, mesh_m, True)]
for j in range(24):
    a = 2 * math.pi * j / 24
    pts = [para(R * i / 8, a) for i in range(9)]
    parts += [tube(pts[i], pts[i + 1], 0.030, gold, 6) for i in range(8)]
# the ring that holds the mesh: a truss of two hoops
for j in range(24):
    a, b = 2 * math.pi * j / 24, 2 * math.pi * (j + 1) / 24
    up = Vector((0, 0, -0.75))
    A, B = para(R, a), para(R, b)
    parts += [tube(A, B, 0.075, gold, 8), tube(A + up, B + up, 0.055, silver, 8), tube(A, A + up, 0.045, silver, 6), tube(A + up, B, 0.028, silver, 6)]
hub = bpy.data.objects.new('hub', None); bpy.context.scene.collection.objects.link(hub)
for o in parts: o.parent = hub
hub.location = (7.6, 0.4, 5.2)
hub.rotation_euler = (math.radians(24), math.radians(-152), math.radians(12))

# body, radar feed and boom
box(0, 0, -1.5, 2.3, 2.1, 3.4, foil, 0.10)
box(0, 0, 1.9, 1.9, 1.8, 1.3, white, 0.08)
box(0, 0, -1.85, 2.6, 2.4, 0.35, white, 0.06)
box(0.1, -1.16, -0.6, 1.3, 0.12, 1.2, dark, 0.03)
box(0.95, -0.2, 2.5, 0.9, 1.1, 0.7, dark, 0.06)
a, b, c = Vector((0.8, 0.3, 3.0)), Vector((4.4, 0.6, 5.1)), Vector((7.4, 0.4, 5.5))
tube(a, b, 0.13, white); tube(b, c, 0.13, white)
for q in (a, b, a.lerp(b, 0.5), b.lerp(c, 0.5)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.22, location=q); bpy.context.object.data.materials.append(dark)

# solar wings, three panels each
for side in (-1, 1):
    tube((side * 1.1, 0, 0.2), (side * 2.0, 0, 0.2), 0.08, silver)
    for i in range(3):
        x = side * (3.1 + i * 2.25)
        box(x, 0, -0.75, 2.12, 0.07, 1.9, cell, 0.02)
        for k in range(1, 6): box(x - 1.06 + k * 2.12 / 6, -0.045, -0.75, 0.014, 0.012, 1.9, silver)
        for k in range(1, 4): box(x, -0.045, -0.75 + k * 1.9 / 4, 2.12, 0.012, 0.014, silver)
        box(x, 0.02, -0.80, 2.2, 0.05, 0.05, silver); box(x, 0.02, 1.13, 2.2, 0.05, 0.05, silver)

cam = camera((-13, -34, 9.5), (2.1, 0, 2.6), 54)
cam.rotation_euler.rotate_axis('Z', math.radians(9))  # a slight roll: it flies, it does not stand
png = render('nisar')
from PIL import Image
im = Image.open(png); bb = im.getbbox(); print(im.size, bb)
m = 8; bb = (max(0, bb[0] - m), max(0, bb[1] - m), min(im.width, bb[2] + m), min(im.height, bb[3] + m))
save(png, 'nisar', quality=88, crop=bb)
