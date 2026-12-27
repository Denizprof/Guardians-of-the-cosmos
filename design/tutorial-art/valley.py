"""One valley, seen the way the introduction needs it: from the side by day and by night, and from above as a camera
sees it by day. The radar view from above is computed from the same ground with simple scattering rules (water mirrors
the pulse away, walls send it back, plants scatter it, slopes facing the radar are brighter), plus speckle."""
from kit import *
import numpy as np
from mathutils import noise

WHAT = [a for a in sys.argv[1:] if not a.startswith('--')] or ['day', 'night', 'top', 'radar']
rnd = random.Random(4)
river = lambda y: 0.9 + 2.3 * math.sin(y * 0.33 + 0.5) + 0.7 * math.sin(y * 0.8)
half = lambda y: 0.62 - 0.018 * y
FIELD = lambda x, y: -9.6 < y < 3.2


def height(x, y):
    d = abs(x - river(y))
    n = noise.noise(Vector((x * 0.16, y * 0.16, 3))) * 0.9 + noise.noise(Vector((x * 0.5, y * 0.5, 7))) * 0.22
    back = max(0.0, (y - 3.5) / 9.0)
    side = max(0.0, (abs(x) - 11) / 9.0)
    h = 0.10 + 0.12 * n + (back ** 1.5) * (1.15 + 1.5 * n) + side ** 1.5 * (0.35 + 0.7 * n)
    h += back * 0.9 * abs(noise.noise(Vector((x * 0.23, y * 0.23, 1)))) + 0.05 * noise.noise(Vector((x * 2, y * 2, 2)))
    bank = min(1.0, max(0.0, (d - half(y)) / (0.55 + 5.5 * back)))
    return h * bank * bank * (3 - 2 * bank) - 0.42 * (1 - bank)


def patch(x, y):
    """The field a point is in: a warped grid."""
    u = x * 0.40 + 0.35 * math.sin(y * 0.5) + 40
    v = y * 0.62 + 0.30 * math.sin(x * 0.45) + 40
    return (int(u) * 7 + int(v) * 13) % 11, (u % 1, v % 1)


COLS = [(0.16, 0.23, 0.05), (0.30, 0.29, 0.07), (0.10, 0.19, 0.045), (0.42, 0.34, 0.11), (0.13, 0.24, 0.06), (0.24, 0.17, 0.08), (0.20, 0.28, 0.06), (0.35, 0.31, 0.09), (0.09, 0.16, 0.04), (0.28, 0.32, 0.09), (0.18, 0.13, 0.07)]


def build(night):
    X0, X1, Y0, Y1 = -30, 30, -11.5, 22
    nx, ny = (320, 170) if DRAFT else (720, 380)
    verts, cols = [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, y = X0 + (X1 - X0) * i / nx, Y0 + (Y1 - Y0) * j / ny
            verts.append((x, y, height(x, y)))
            k, (u, v) = patch(x, y)
            d = abs(x - river(y)) - half(y)
            if d < 0.35: c = (0.21, 0.17, 0.10)
            elif FIELD(x, y) and abs(x) < 15:
                c = COLS[k]
                if min(u, 1 - u) < 0.035 or min(v, 1 - v) < 0.045: c = (0.06, 0.11, 0.03)
            else:
                g = 0.5 + 0.5 * noise.noise(Vector((x * 0.6, y * 0.6, 5)))
                c = (0.045 + 0.05 * g, 0.09 + 0.06 * g, 0.03)
            cols.append(c)
    faces = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    ground = mat('ground', rough=0.95, spec=0.15)
    o = mesh('ground', verts, faces, ground, True)
    at = o.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', [v for c in cols for v in (*c, 1)])
    t = ground.node_tree
    a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'col'
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 9; n.inputs['Detail'].default_value = 8
    co = t.nodes.new('ShaderNodeTexCoord'); t.links.new(co.outputs['Object'], n.inputs['Vector'])
    hs = t.nodes.new('ShaderNodeHueSaturation'); mr = t.nodes.new('ShaderNodeMapRange')
    mr.inputs['To Min'].default_value = 0.62; mr.inputs['To Max'].default_value = 1.45
    t.links.new(n.outputs[0], mr.inputs[0]); t.links.new(mr.outputs[0], hs.inputs['Value']); t.links.new(a.outputs[0], hs.inputs['Color'])
    t.links.new(hs.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color'])
    bump(ground, 26, 0.35, 8)

    water = mat('water', (0.012, 0.055, 0.085), 0.035, 0.0, spec=0.9)
    bump(water, 3.2, 0.05, 4)
    w = mesh('water', [(-26, -11.5, -0.13), (26, -11.5, -0.13), (26, 22, -0.13), (-26, 22, -0.13)], [(0, 1, 2, 3)], water)

    leaf = [mat('leaf%d' % i, c, 0.9, spec=0.2) for i, c in enumerate([(0.05, 0.13, 0.03), (0.08, 0.17, 0.035), (0.035, 0.10, 0.035), (0.11, 0.17, 0.04)])]
    trees = [tree('round', leaf[i % 4], None, i) for i in range(5)] + [tree('pine', leaf[2], None, 9), tree('pine', leaf[0], None, 10)]
    spots = []
    houses = []
    walls = [mat('wall%d' % i, c, 0.8) for i, c in enumerate([(0.80, 0.76, 0.68), (0.72, 0.62, 0.50), (0.86, 0.84, 0.80), (0.62, 0.50, 0.42)])]
    roof = [mat('roof%d' % i, c, 0.75) for i, c in enumerate([(0.42, 0.13, 0.07), (0.34, 0.11, 0.07), (0.25, 0.16, 0.12)])]
    glow = mat('window', (0.9, 0.7, 0.4), 0.5, emit=(1.0, 0.62, 0.24), strength=26 if night else 0.0)
    for _ in range(1200):  # the village on the right bank
        x, y = rnd.gauss(6.4, 2.0), rnd.gauss(-1.2, 1.7)
        if abs(x - river(y)) < 2.0 or any((x - a) ** 2 + (y - b) ** 2 < 1.05 for a, b, *_ in houses): continue
        houses.append((x, y, rnd.uniform(0, 3.14) if rnd.random() < 0.25 else rnd.choice([0.1, 1.67])))
        if len(houses) >= 26: break
    plan = []
    for x, y, r in houses:
        z = height(x, y) - 0.03
        L, W, H = rnd.uniform(0.62, 0.92), rnd.uniform(0.46, 0.58), rnd.uniform(0.34, 0.55)
        plan.append((x, y, r, L, W, H))
        e = bpy.data.objects.new('h', None); bpy.context.scene.collection.objects.link(e); e.location = (x, y, z); e.rotation_euler = (0, 0, r)
        parts = [box(0, 0, 0, L, W, H, rnd.choice(walls))]
        q = 0.05
        parts.append(mesh('roof', [(-L / 2 - q, -W / 2 - q, H), (L / 2 + q, -W / 2 - q, H), (L / 2 + q, W / 2 + q, H), (-L / 2 - q, W / 2 + q, H), (-L / 2 - q, 0, H + 0.30), (L / 2 + q, 0, H + 0.30)], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)], rnd.choice(roof)))
        for s in (-1, 1):
            for k in (-0.24, 0.24): parts.append(box(k * L, s * (W / 2 + 0.004), H * 0.42, 0.11, 0.012, 0.15, glow))
            parts.append(box(s * (L / 2 + 0.004), 0, H * 0.42, 0.012, 0.11, 0.15, glow))
        for p_ in parts: p_.parent = e
    n = 3000 if DRAFT else 9000
    tries = 0
    while len(spots) < n and tries < 90000:
        tries += 1
        x, y = rnd.uniform(-29, 29), rnd.uniform(-10.6, 21)
        d = abs(x - river(y)) - half(y)
        if d < 0.35: continue
        if any((x - a) ** 2 + (y - b) ** 2 < 0.5 for a, b, *_ in houses): continue
        wild = not (FIELD(x, y) and abs(x) < 15)
        if wild:
            if noise.noise(Vector((x * 0.3, y * 0.3, 11))) < -0.12: continue
        else:
            _, (u, v) = patch(x, y)
            hedge = min(u, 1 - u) < 0.03 or min(v, 1 - v) < 0.04
            if not (hedge and rnd.random() < 0.55) and not (d < 0.8 and rnd.random() < 0.28): continue
        s = rnd.uniform(0.24, 0.46) * (1.1 if wild else 0.95)
        spots.append((x, y, s))
        put(rnd.choice(trees if y > 5 else trees[:5]), (x, y, height(x, y) - 0.05), (s, s, s * rnd.uniform(0.85, 1.25)), rnd.uniform(0, 6))
    return plan, spots


SIDE = (1600, 640)
for what in WHAT:
    if what in ('day', 'night'):
        s = reset(*SIDE, samples=96, exposure=0.15 if what == 'day' else 0.4)
        build(what == 'night')
        if what == 'day':
            world((0.42, 0.62, 0.92), 0.85)
            sun(34, 158, 4.6, (1.0, 0.92, 0.80), 1.2)  # from the left, where the drawing has its sun
        else:
            world((0.018, 0.034, 0.085), 0.9)
            sun(52, 60, 0.20, (0.55, 0.70, 1.0), 2.0)
        camera((0.4, -25, 6.4), (0.4, 3.0, 1.35), 40)
        png = render('valley-' + what)
        haze(png, 26, 50, (150, 186, 222) if what == 'day' else (16, 27, 52), 0.62 if what == 'day' else 0.7)
        save(png, 'valley-' + what, quality=80)
    if what in ('top', 'radar'):
        s = reset(1200, 620, samples=96, exposure=0.1)
        houses, spots = build(False)
        world((0.45, 0.62, 0.90), 0.7)
        sun(48, 158, 4.4, (1.0, 0.94, 0.84), 1.0)
        c = camera((2.2, -1.4, 60), (2.2, -1.4, 0), ortho=22)
        c.rotation_euler = (0, 0, 0)
        if what == 'top':
            save(render('valley-top'), 'valley-top', quality=78, size=(800, 413))
        else:
            # the same ground through a radar's eyes, 40 degrees to the side, looking from the right
            W, H = 800, 413
            sx = 22 / W
            xs = 2.2 + (np.arange(W) - W / 2 + 0.5) * sx
            ys = -1.4 - (np.arange(H) - H / 2 + 0.5) * sx
            z = np.array([[height(x, y) for x in xs] for y in ys])
            inc = math.radians(40)
            gx = np.gradient(z, sx, axis=1)
            facing = np.clip(math.cos(inc) + math.sin(inc) * (gx), 0.05, 2)  # slope towards +x, the side of the radar
            db = np.zeros((H, W))
            base = [-10.5, -12.5, -9.8, -13.0, -10.2, -14.0, -11.0, -12.0, -9.6, -11.6, -14.6]
            for j, y in enumerate(ys):
                for i, x in enumerate(xs):
                    d = abs(x - river(y)) - half(y)
                    k, (u, v) = patch(x, y)
                    if z[j, i] < -0.12: db[j, i] = -24
                    elif FIELD(x, y) and abs(x) < 15: db[j, i] = base[k]
                    else: db[j, i] = -9.0
            db += 7 * (facing - math.cos(inc))
            p = 10 ** (db / 10)
            yy, xx = np.mgrid[0:H, 0:W]
            def stamp(x, y, r, dbv, dx=0.0):
                cx, cy = (x + dx - 2.2) / sx + W / 2, -(y + 1.4) / sx + H / 2
                R = r / sx
                a, b, c_, e = int(max(0, cx - R - 1)), int(min(W, cx + R + 2)), int(max(0, cy - R - 1)), int(min(H, cy + R + 2))
                if a >= b or c_ >= e: return
                m = (xx[c_:e, a:b] - cx) ** 2 + (yy[c_:e, a:b] - cy) ** 2 < R * R
                p[c_:e, a:b][m] = 10 ** (dbv / 10)
            for x, y, q in spots:
                stamp(x, y, 0.34 * q, -16.5, -0.62 * q)  # its radar shadow, away from the satellite
                stamp(x, y, 0.40 * q, -7.0, 0.08 * q)  # leaves and branches scatter in every direction
            def patch_(x, y, r, l, w, dbv, dx=0.0):
                cx, cy = (x + dx - 2.2) / sx + W / 2, -(y + 1.4) / sx + H / 2
                a, b, c_, e = int(max(0, cx - 40)), int(min(W, cx + 40)), int(max(0, cy - 40)), int(min(H, cy + 40))
                if a >= b or c_ >= e: return
                X, Y = (xx[c_:e, a:b] - cx) * sx, -(yy[c_:e, a:b] - cy) * sx
                u, v_ = X * math.cos(r) + Y * math.sin(r), -X * math.sin(r) + Y * math.cos(r)
                p[c_:e, a:b][(abs(u) < l / 2) & (abs(v_) < w / 2)] = 10 ** (dbv / 10)
            for x, y, r, L_, W_, h_ in houses:
                patch_(x, y, r, L_, W_, -19, -h_ * math.tan(inc) * 1.15)  # behind it: no signal arrives
                patch_(x, y, r, L_, W_, -7.5)
                # the walls that face the radar, with the ground in front of them: straight back
                for ang, along, off in ((r, W_, L_ / 2), (r + math.pi, W_, L_ / 2), (r + math.pi / 2, L_, W_ / 2), (r - math.pi / 2, L_, W_ / 2)):
                    f_ = math.cos(ang)
                    if f_ > 0.25: patch_(x + (off + 0.045) * math.cos(ang), y + (off + 0.045) * math.sin(ang), ang, 0.13, along, 1 + 6 * f_)
            g = np.random.default_rng(3).gamma(4, 1 / 4, p.shape)  # speckle, four looks
            v = 10 * np.log10(p * g + 1e-6)
            im = np.clip((v + 24) / 25, 0, 1) ** 0.95
            from PIL import Image
            q = os.path.join(TMP, 'valley-radar.png')
            Image.fromarray((im * 255).astype('uint8')).convert('RGB').save(q)
            save(q, 'valley-radar', quality=70)
