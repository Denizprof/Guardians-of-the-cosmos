"""Three grounds cut out of the Earth: calm water, a field, a town. Drawn to the grid of the diagram that uses them
(tutorial/scenes.tsx, EchoScene): 1 unit here = 10 units there, x = (svg - 320) / 10, the surface line is z = 0, and the
wall that sends the pulse straight back stands at svg x = 549."""
from kit import *

EL = math.radians(14)
reset(1860, 516, samples=130, exposure=0.25)
world((0.10, 0.15, 0.26), 0.8)
sun(42, -128, 3.4, (1.0, 0.93, 0.82), 1.5)
area((8, 26, 16), (4, 0, 0), 14, 2600, (0.45, 0.66, 1.0))
area((-30, -20, 14), (0, 0, 0), 16, 1500, (0.9, 0.95, 1.0))
X = lambda sx: (sx - 320) / 10
rnd = random.Random(2)
D, T = 9.0, 2.6

def earth(cx, w, top, strata, m_top):
    """A block of ground with layers on its cut face."""
    z = 0.0
    for h, c in strata:
        m = mat('s', c, 0.95, spec=0.2); bump(m, 3.0, 0.8, 8); grain(m, 1.3)
        box(cx, 0, z - h, w, D, h, m, 0.03); z -= h

# ---- water: clear, deep, still
cx = X(200)
sand = mat('sand', (0.30, 0.25, 0.17), 0.95); bump(sand, 4, 0.6); grain(sand, 2.0)
box(cx, 0, -T, 16, D, 0.55, sand, 0.04)
w = mat('water', rough=0.03, spec=1.0); t = w.node_tree
g = t.nodes.new('ShaderNodeNewGeometry'); sx = t.nodes.new('ShaderNodeSeparateXYZ'); cr = t.nodes.new('ShaderNodeValToRGB'); mr = t.nodes.new('ShaderNodeMapRange')
mr.inputs['From Min'].default_value = -T + 0.5; mr.inputs['From Max'].default_value = 0.0
e = cr.color_ramp.elements; e[0].color = (0.004, 0.035, 0.12, 1); e[1].color = (0.035, 0.30, 0.62, 1); q = e.new(0.93); q.color = (0.02, 0.19, 0.46, 1)
t.links.new(g.outputs['Position'], sx.inputs[0]); t.links.new(sx.outputs[2], mr.inputs[0]); t.links.new(mr.outputs[0], cr.inputs[0]); t.links.new(cr.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color'])
bump(w, 0.9, 0.035, 2)
box(cx, 0, -T + 0.55, 15.98, D, T - 0.55, w, 0.05)

# ---- a field: rows of young maize
cx = X(370)
earth(cx, 16, None, [(0.5, (0.085, 0.052, 0.028)), (0.95, (0.17, 0.10, 0.055)), (1.15, (0.24, 0.16, 0.09))], None)
soil = mat('soil', (0.115, 0.075, 0.042), 1.0, spec=0.1); bump(soil, 5, 1.0, 10); grain(soil, 2.2, stretch=(1, 1, 1))
rows = 14
gm = []
nx = 160
for i in range(nx + 1):
    x = -8 + 16 * i / nx
    gm.append((x, 0.10 * math.cos((x + 8) / 16 * rows * 2 * math.pi)))
v = [(cx + x, y, z + 0.06) for y in (-D / 2, D / 2) for x, z in gm]
mesh('furrows', v, [(i, i + 1, nx + 2 + i, nx + 1 + i) for i in range(nx)], soil, True)
leafs = [mat('leaf%d' % i, c, 0.65, spec=0.35) for i, c in enumerate([(0.10, 0.27, 0.035), (0.14, 0.33, 0.05), (0.075, 0.21, 0.03)])]
def maize(m, seed):
    r = random.Random(seed); vs, fs = [], []
    for k in range(7):
        a = k * 2.4 + r.uniform(-.3, .3); L = r.uniform(0.50, 0.78); z0 = 0.10 + k * 0.11; w_ = 0.045
        d = Vector((math.cos(a), math.sin(a), 0)); s_ = Vector((-d.y, d.x, 0)) * w_
        pts = [Vector((0, 0, z0)) + d * (L * q) + Vector((0, 0, L * (1.0 * q - 1.25 * q * q))) for q in (0, .25, .5, .75, 1)]
        b = len(vs)
        for q, pt in enumerate(pts): vs += [tuple(pt - s_ * (1 - q / 4.4)), tuple(pt + s_ * (1 - q / 4.4))]
        fs += [(b + 2 * q, b + 2 * q + 1, b + 2 * q + 3, b + 2 * q + 2) for q in range(4)]
    b = len(vs); vs += [(0.02, 0, 0), (-0.02, 0.02, 0), (-0.02, -0.02, 0), (0, 0, 1.0)]; fs += [(b, b + 1, b + 3), (b + 1, b + 2, b + 3), (b + 2, b, b + 3)]
    me = bpy.data.meshes.new('maize'); me.from_pydata(vs, [], fs); me.materials.append(m); return me
plants = [maize(leafs[i % 3], i) for i in range(6)]
for i in range(rows):
    x = cx - 8 + 16 * (i + 0.5) / rows + 8 / rows
    if x > cx + 7.8: continue
    for k in range(17):
        s_ = rnd.uniform(0.85, 1.2)
        put(rnd.choice(plants), (x + rnd.uniform(-.06, .06), -4.2 + k * 0.52 + rnd.uniform(-.08, .08), 0.10), (s_, s_, s_ * 1.15), rnd.uniform(0, 6.28))

# ---- a town: flat street, straight walls
cx = X(540)
earth(cx, 16, None, [(0.22, (0.085, 0.09, 0.10)), (0.55, (0.20, 0.19, 0.18)), (1.83, (0.15, 0.125, 0.10))], None)
road = mat('road', (0.035, 0.037, 0.042), 0.75); bump(road, 30, 0.2)
pave = mat('pave', (0.27, 0.28, 0.30), 0.85); bump(pave, 12, 0.2); grain(pave, 3, 0.8, 1.2, (1, 1, 1))
box(cx, 0, 0, 16, D, 0.02, pave)
box(X(518), 0, 0.02, 4.2, D, 0.015, road)
line = mat('line', (0.75, 0.72, 0.62), 0.8)
for k in range(6): box(X(518), -4 + k * 1.6, 0.036, 0.10, 0.75, 0.006, line)
conc = [mat('c%d' % i, c, 0.72) for i, c in enumerate([(0.46, 0.49, 0.54), (0.40, 0.31, 0.25), (0.55, 0.52, 0.46)])]
for c_ in conc: grain(c_, 0.8, 0.86, 1.14, (1, 1, 0.5))
glass = mat('glass', (0.03, 0.05, 0.08), 0.06, 0.4, spec=0.9)
lit = mat('lit', (1, .75, .4), 0.5, emit=(1.0, 0.46, 0.10), strength=1.5)
def house(x0, x1, y, d, h, m, floors, cols):
    w_, c_ = x1 - x0, (x0 + x1) / 2
    box(c_, y, 0.02, w_, d, h, m, 0.03); box(c_, y, h, w_ - 0.18, d - 0.18, 0.12, conc[0], 0.02); box(c_ + w_ * 0.18, y + d * 0.1, h + 0.1, 0.7, 0.7, 0.42, conc[2], 0.02)
    for f in range(floors):
        z = 0.55 + f * (h - 0.6) / floors
        for k in range(cols):
            x = x0 + w_ * (k + 0.5) / cols
            box(x, y - d / 2 - 0.004, z, w_ / cols * 0.62, 0.03, 0.46, lit if rnd.random() < 0.30 else glass)
        for k in range(4):
            box(x0 - 0.004, y - d / 2 + d * (k + 0.5) / 4, z, 0.03, d / 4 * 0.6, 0.46, lit if rnd.random() < 0.2 else glass)
house(X(549), X(585), 0.2, 5.4, 8.4, conc[0], 9, 4)
house(X(593), X(616), -0.6, 5.0, 4.6, conc[1], 5, 3)
house(X(465), X(491), 1.6, 4.4, 2.6, conc[2], 2, 3)
tl = [tree('round', leafs[i % 3], None, 20 + i) for i in range(3)]
for x, y in [(497, -3.6), (497, -1.6), (497, 0.6), (497, 2.8), (470, -3.4), (482, -3.7), (605, -3.9)]: put(rnd.choice(tl), (X(x), y, 0), 0.95, rnd.uniform(0, 6))
for x, y, c in [(512, -2.4, (0.55, 0.05, 0.04)), (524, 1.0, (0.65, 0.66, 0.68))]:
    m = mat('car', c, 0.25, 0.3); box(X(x), y, 0.12, 0.62, 1.35, 0.26, m, 0.08); box(X(x), y + 0.05, 0.36, 0.54, 0.75, 0.22, glass, 0.08)

# the picture covers svg x 10..630 and y 116..288
mid = (250 - 202) / 10 / math.cos(EL)
c = camera((0, -60 * math.cos(EL), mid + 60 * math.sin(EL)), (0, 0, mid), ortho=62)
save(render('echo'), 'echo', quality=82)
