"""Clouds for the valley: a bank of cumulus from the side (path-traced volume), and the cover a camera sees from above."""
from kit import *
import numpy as np
from PIL import Image

WHAT = [a for a in sys.argv[1:] if not a.startswith('--')] or ['side', 'top']
if 'side' in WHAT:
    reset(900, 252, samples=72, exposure=0.7)  # clouds are soft: a smaller picture, enlarged, looks the same
    s = bpy.context.scene
    s.cycles.volume_bounces = 3
    s.cycles.max_bounces = 6
    world((0.50, 0.64, 0.90), 1.0)
    sun(38, 158, 7.0, (1.0, 0.95, 0.88), 2.0)
    m = bpy.data.materials.new('cloud'); m.use_nodes = True; t = m.node_tree
    t.nodes.remove(t.nodes['Principled BSDF'])
    v = t.nodes.new('ShaderNodeVolumePrincipled'); v.inputs['Color'].default_value = (1, 1, 1, 1); v.inputs['Anisotropy'].default_value = 0.35
    co = t.nodes.new('ShaderNodeTexCoord'); n = t.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 1.5; n.inputs['Detail'].default_value = 9; n.inputs['Roughness'].default_value = 0.62
    r = t.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = 0.40; r.inputs['From Max'].default_value = 0.56; r.inputs['To Max'].default_value = 9
    geo = t.nodes.new('ShaderNodeNewGeometry')
    t.links.new(geo.outputs['Position'], n.inputs['Vector']); t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], v.inputs['Density'])
    t.links.new(v.outputs[0], t.nodes['Material Output'].inputs['Volume'])
    rnd = random.Random(8)
    parts = []
    for cx, cz, k in [(-4.9, 0.1, 1.0), (-1.4, 0.55, 1.35), (2.4, 0.25, 1.15), (5.6, 0.0, 0.8)]:
        for i in range(13):
            a = rnd.uniform(0, math.pi)
            d = rnd.uniform(0, 1.15) * k
            rad = rnd.uniform(0.42, 0.82) * k * (1 - 0.32 * d / (1.3 * k))
            bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=rad, location=(cx + 1.45 * d * math.cos(a), rnd.uniform(-0.5, 0.5), cz + 0.62 * d * math.sin(a)))
            parts.append(bpy.context.object)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.object
    rm = o.modifiers.new('r', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = 0.10
    o.data.materials.clear(); o.data.materials.append(m)
    camera((0, -30, -1.0), (0, 0, 0.55), ortho=16)
    png = render('clouds-side')
    # the denoiser cleans the colour, not the coverage: smooth that here
    from PIL import ImageFilter
    im = Image.open(png); r_, g_, b_, a_ = im.split()
    a_ = a_.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.6 if not DRAFT else 0.8))
    k = Image.merge('RGB', (r_, g_, b_)).filter(ImageFilter.GaussianBlur(3)); hard = a_.point(lambda v: 255 if v > 235 else 0)
    rgb = Image.composite(Image.merge('RGB', (r_, g_, b_)), k, hard.filter(ImageFilter.GaussianBlur(2)))
    Image.merge('RGBA', (*rgb.split(), a_)).save(png)
    save(png, 'clouds', quality=78, size=(1200, 336))
if 'top' in WHAT:
    rng = np.random.default_rng(12)
    W, H = 800, 413
    def fbm(seed, oct_=7, base=3):
        g = np.random.default_rng(seed); out = np.zeros((H, W)); amp = 1
        for o in range(oct_):
            k = base * 2 ** o
            a = Image.fromarray(g.random((int(k * H / W) + 3, k + 3)).astype('float32')).resize((W, H), Image.BICUBIC)
            out += np.asarray(a) * amp; amp *= 0.55
        out -= out.min(); return out / out.max()
    from PIL import ImageFilter
    a = fbm(5, 6, 2); b = np.abs(fbm(9, 6, 4) * 2 - 1)  # billows: the folds between them are the shadows
    h = 0.62 * a + 0.55 * np.sqrt(b)
    h = np.asarray(Image.fromarray((255 * (h - h.min()) / (h.max() - h.min())).astype('uint8')).filter(ImageFilter.GaussianBlur(2.2))) / 255.0
    gx, gy = np.gradient(h, axis=1), np.gradient(h, axis=0)
    light = np.clip(0.60 + 0.42 * h + 9 * (gx * 0.9 + gy * 0.6), 0, 1)[..., None]
    c = light * np.array([250, 252, 255.0]) + (1 - light) * np.array([112, 130, 160.0])
    al = np.full((H, W), 255.0)
    Image.fromarray(np.dstack([c, al]).clip(0, 255).astype('uint8')).save(os.path.join(TMP, 'clouds-top.png'))
    save(os.path.join(TMP, 'clouds-top.png'), 'clouds-top', quality=62)
