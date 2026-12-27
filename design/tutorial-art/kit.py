"""Shared pieces for the ray-traced pictures of the tutorials (Blender Cycles, `pip install bpy pillow numpy`).

Run one scene:  python design/tutorial-art/<scene>.py [--draft]
Pictures go to web/public/intro. Nothing here is a photograph or a measurement: they are illustrations of how a
radar satellite works, built to scale only where a comment says so.
"""
import math, os, random, sys
import bpy
from mathutils import Vector

DRAFT = '--draft' in sys.argv
OUT = os.environ.get('ART_OUT') or os.path.normpath(os.path.join(os.path.dirname(__file__), '../../web/public/intro'))
TMP = os.environ.get('ART_TMP', '/tmp')


def reset(w, h, samples=256, transparent=True, exposure=0.0, look='AgX - Medium High Contrast', view='AgX'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    k = 0.5 if DRAFT else 1
    s.render.resolution_x, s.render.resolution_y = int(w * k), int(h * k)
    s.cycles.samples = 40 if DRAFT else samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 8
    s.cycles.transparent_max_bounces = 16
    s.render.film_transparent = transparent
    s.view_settings.view_transform = view
    s.view_settings.look = look
    s.view_settings.exposure = exposure
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True
    return s


def world(color=(0.05, 0.08, 0.14), strength=1.0):
    bg = bpy.context.scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (*color, 1)
    bg.inputs[1].default_value = strength


def mat(name, color=(0.8, 0.8, 0.8), rough=0.6, metal=0.0, emit=None, strength=1.0, transmission=0.0, ior=1.45, alpha=1.0, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Transmission Weight'].default_value = transmission
    b.inputs['IOR'].default_value = ior
    b.inputs['Alpha'].default_value = alpha
    b.inputs['Specular IOR Level'].default_value = spec
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = strength
    return m


def bump(m, scale=8, strength=0.4, detail=6, kind='ShaderNodeTexNoise', coord='Object'):
    t = m.node_tree
    n = t.nodes.new(kind)
    n.inputs['Scale'].default_value = scale
    if 'Detail' in n.inputs:
        n.inputs['Detail'].default_value = detail
    c = t.nodes.new('ShaderNodeTexCoord')
    t.links.new(c.outputs[coord], n.inputs['Vector'])
    b = t.nodes.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = strength
    t.links.new(n.outputs[0], b.inputs['Height'])
    t.links.new(b.outputs[0], t.nodes['Principled BSDF'].inputs['Normal'])
    return n


def grain(m, scale=1.6, lo=0.62, hi=1.4, stretch=(1, 1, 3.5)):
    """Uneven colour, drawn out sideways like layers of soil and rock."""
    t = m.node_tree
    p = t.nodes['Principled BSDF'].inputs['Base Color']
    g, mp, n, r, h = (t.nodes.new(k) for k in ('ShaderNodeNewGeometry', 'ShaderNodeMapping', 'ShaderNodeTexNoise', 'ShaderNodeMapRange', 'ShaderNodeHueSaturation'))
    mp.inputs['Scale'].default_value = stretch
    n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, n.inputs['Roughness'].default_value = scale, 10, 0.68
    r.inputs['From Min'].default_value, r.inputs['From Max'].default_value = 0.3, 0.7
    r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = lo, hi
    t.links.new(g.outputs['Position'], mp.inputs[0])
    t.links.new(mp.outputs[0], n.inputs['Vector'])
    t.links.new(n.outputs[0], r.inputs[0])
    t.links.new(r.outputs[0], h.inputs['Value'])
    h.inputs['Color'].default_value = p.default_value
    t.links.new(h.outputs[0], p)


def mesh(name, verts, faces, m=None, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if m:
        me.materials.append(m)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return o


def box(x, y, z, w, d, h, m=None, bevel=0.0, name='box'):
    """A box standing on z, centred on x and y."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2))
    o = bpy.context.object
    o.name = name
    o.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if m:
        o.data.materials.append(m)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width = bevel
        b.segments = 3
    return o


def tube(a, b, r, m=None, sides=12):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=(b - a).length, vertices=sides, location=(a + b) / 2)
    o = bpy.context.object
    o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler()
    if m:
        o.data.materials.append(m)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def sun(elev, azim, strength=4.0, color=(1, 0.95, 0.88), angle=1.0):
    """Light from azimuth `azim` (degrees, 0 = +x, 90 = +y) at height `elev`."""
    l = bpy.data.lights.new('sun', 'SUN')
    l.energy, l.color, l.angle = strength, color, math.radians(angle)
    o = bpy.data.objects.new('sun', l)
    e, a = math.radians(elev), math.radians(azim)
    d = Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def area(loc, target, size, energy, color=(1, 1, 1)):
    l = bpy.data.lights.new('area', 'AREA')
    l.energy, l.color, l.size = energy, color, size
    o = bpy.data.objects.new('area', l)
    o.location = loc
    o.rotation_euler = (Vector(loc) - Vector(target)).to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def camera(loc, target, lens=50, ortho=None):
    c = bpy.data.cameras.new('cam')
    c.clip_end = 2000
    if ortho:
        c.type, c.ortho_scale = 'ORTHO', ortho
    else:
        c.lens = lens
    o = bpy.data.objects.new('cam', c)
    o.location = loc
    o.rotation_euler = (Vector(loc) - Vector(target)).to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    return o


def tree(kind, m_leaf, m_trunk, seed=0):
    """A small tree as one object, to be instanced."""
    r = random.Random(seed)
    verts, faces = [], []
    import bmesh
    bm = bmesh.new()
    if kind == 'pine':
        for i in range(5):
            z, rad = 0.25 + i * 0.27, 0.42 * (1 - i / 5.6)
            bmesh.ops.create_cone(bm, cap_ends=True, segments=9, radius1=rad, radius2=rad * 0.18, depth=0.42, matrix=__import__('mathutils').Matrix.Translation((r.uniform(-.02, .02), r.uniform(-.02, .02), z + 0.21)))
    else:
        for i in range(7):
            a = r.uniform(0, 6.28)
            d = 0.0 if i == 0 else r.uniform(0.12, 0.26)
            bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r.uniform(0.22, 0.36), matrix=__import__('mathutils').Matrix.Translation((d * math.cos(a), d * math.sin(a), 0.72 + r.uniform(-0.18, 0.3))))
        for v in bm.verts:
            v.co += Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * 0.035
    me = bpy.data.meshes.new('tree')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m_leaf)
    return me


def put(me, loc, scale=1.0, rot=0.0, coll=None):
    o = bpy.data.objects.new('i', me)
    o.location = loc
    o.scale = (scale, scale, scale) if not isinstance(scale, tuple) else scale
    o.rotation_euler = (0, 0, rot)
    (coll or bpy.context.scene.collection).objects.link(o)
    return o


def render(name):
    p = os.path.join(TMP, name + '.png')
    bpy.context.scene.render.filepath = p
    bpy.ops.render.render(write_still=True)
    return p


def save(png, name, size=None, quality=84, crop=None):
    from PIL import Image
    im = Image.open(png)
    if crop:
        im = im.crop(crop)
    if size:
        im = im.resize(size, Image.LANCZOS)
    os.makedirs(OUT, exist_ok=True)
    f = os.path.join(OUT, name + '.webp')
    im.save(f, quality=quality, method=6)
    print(name, im.size, os.path.getsize(f) // 1024, 'KB')


def haze(png, near, far, color, most=0.6):
    """Air between the camera and the hills: a second, quick render of the distance tints the first one."""
    import numpy as np
    from PIL import Image
    s = bpy.context.scene
    m = bpy.data.materials.new('depth')
    m.use_nodes = True
    t = m.node_tree
    for n in list(t.nodes):
        if n.type != 'OUTPUT_MATERIAL':
            t.nodes.remove(n)
    cam, mr, em = t.nodes.new('ShaderNodeCameraData'), t.nodes.new('ShaderNodeMapRange'), t.nodes.new('ShaderNodeEmission')
    mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = near, far
    t.links.new(cam.outputs['View Distance'], mr.inputs[0])
    t.links.new(mr.outputs[0], em.inputs[0])
    t.links.new(em.outputs[0], t.nodes['Material Output'].inputs[0])
    bpy.context.view_layer.material_override = m
    keep = (s.cycles.samples, s.cycles.use_denoising, s.view_settings.view_transform, s.view_settings.look, s.view_settings.exposure)
    s.cycles.samples, s.cycles.use_denoising = 12, False
    s.view_settings.look = 'None'
    s.view_settings.view_transform, s.view_settings.exposure = 'Raw', 0
    d = render('depth')
    bpy.context.view_layer.material_override = None
    s.cycles.samples, s.cycles.use_denoising = keep[:2]
    s.view_settings.view_transform, s.view_settings.look, s.view_settings.exposure = keep[2:]
    a = np.asarray(Image.open(png).convert('RGBA')).astype(float)
    z = np.asarray(Image.open(d).convert('RGBA')).astype(float)
    k = (np.clip(z[..., 0] / np.maximum(z[..., 3], 1), 0, 1) ** 1.2 * most)[..., None]
    a[..., :3] = a[..., :3] * (1 - k) + np.array(color, float) * k
    Image.fromarray(a.clip(0, 255).astype('uint8')).save(png)
    return png
