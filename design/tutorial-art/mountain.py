"""A mountain cut open: the picture of the third chapter. The colours of the cut are the app's height zones."""
from kit import *
from mathutils import noise

reset(1080, 640, samples=120, exposure=0.35)
world((0.13, 0.19, 0.32), 0.9)
sun(30, -150, 4.6, (1.0, 0.88, 0.72), 1.0)
area((14, 16, 14), (0, 0, 2), 12, 2400, (0.45, 0.66, 1.0))
area((-6, -24, 6), (0, 0, 1), 14, 900, (1.0, 0.95, 0.9))
def h(x, y):
    r = math.hypot(x * 0.92 - 0.3, y * 0.8)
    a = 6.3 * math.exp(-(r / 3.5) ** 1.35) + 2.1 * math.exp(-(math.hypot(x + 6.0, y - 1.4) / 2.4) ** 2)  + 1.5 * math.exp(-(math.hypot(x - 6.6, y - 0.5) / 2.2) ** 2)
    n = 0; f = 0.55; am = 0.75
    for k in range(6):
        n += am * (1 - 2 * abs(noise.noise(Vector((x * f, y * f, 3.3 + k))))) ; f *= 2.05; am *= 0.47
    return max(0.0, a * (0.82 + 0.16 * n) + 0.25 + 0.10 * n)
W, D = 19.0, 5.6
nx, ny = 420, 130
v = [(-W / 2 + W * i / nx, D * j / ny, h(-W / 2 + W * i / nx, D * j / ny)) for j in range(ny + 1) for i in range(nx + 1)]
f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
top = mat('top', rough=0.9, spec=0.25)
t = top.node_tree; p = t.nodes['Principled BSDF']
g = t.nodes.new('ShaderNodeNewGeometry'); s = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Position'], s.inputs[0])
nz = t.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.2; nz.inputs['Detail'].default_value = 8; t.links.new(g.outputs['Position'], nz.inputs['Vector'])
ad = t.nodes.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = 1.5; t.links.new(nz.outputs[0], ad.inputs[0]); t.links.new(s.outputs[2], ad.inputs[2])
mr = t.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.75; mr.inputs['From Max'].default_value = 7.0; t.links.new(ad.outputs[0], mr.inputs[0])
cr = t.nodes.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements
stops = [(0.0, (0.17, 0.27, 0.07)), (0.16, (0.045, 0.13, 0.04)), (0.36, (0.055, 0.14, 0.045)), (0.44, (0.27, 0.27, 0.12)), (0.56, (0.20, 0.17, 0.14)), (0.70, (0.17, 0.155, 0.15)), (0.76, (0.93, 0.95, 1.0)), (1.0, (0.97, 0.98, 1.0))]
while len(e) < len(stops): e.new(0.5)
for el, (q, c) in zip(e, stops): el.position = q; el.color = (*c, 1)
t.links.new(mr.outputs[0], cr.inputs[0]); t.links.new(cr.outputs[0], p.inputs['Base Color']); bump(top, 5, 0.5, 9)
mesh('hill', v, f, top, True)
# the cut face, in bands of height
bands = [(-1.2, 0.0, (0.115, 0.085, 0.065)), (0.0, 1.1, (0.30, 0.42, 0.16)), (1.1, 2.6, (0.11, 0.26, 0.10)), (2.6, 3.6, (0.42, 0.38, 0.17)), (3.6, 4.7, (0.30, 0.23, 0.185)), (4.7, 9.0, (0.86, 0.90, 0.97))]
xs = [-W / 2 + W * i / nx for i in range(nx + 1)]; hs = [h(x, 0) for x in xs]
for a, b, c in bands:
    m = mat('band', c, 0.92, spec=0.2); bump(m, 3.4, 0.9, 9); grain(m, 1.1, 0.6, 1.4)
    vs, fs = [], []
    for x, z in zip(xs, hs): vs += [(x, -0.01, min(max(a, -1.2), z) if z > a else z), (x, -0.01, min(b, z) if z > a else z)]
    fs = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(nx)]
    mesh('cut', vs, fs, m)
side = mat('side', (0.115, 0.085, 0.065), 0.95); bump(side, 3, .6); grain(side, 1.1)
for x in (-W / 2, W / 2): mesh('side', [(x, 0, -1.2), (x, D, -1.2), (x, D, h(x, D)), (x, 0, h(x, 0))], [(0, 1, 2, 3)], side)
edge = mat('edge', (0.9, 0.45, 0.07), 0.6, emit=(1.0, 0.42, 0.04), strength=0.55)
for i in range(0, nx - 1, 2): tube((xs[i], -0.03, hs[i] + 0.02), (xs[i + 2], -0.03, hs[i + 2] + 0.02), 0.035, edge, 6)
rnd = random.Random(1); leaf = mat('leaf', (0.035, 0.10, 0.03), 0.9, spec=.2); pine = tree('pine', leaf, None, 3)
for _ in range(1500 if not DRAFT else 500):
    x, y = rnd.uniform(-W / 2, W / 2), rnd.uniform(0.25, D); z = h(x, y)
    if 0.75 < z < 2.7 and noise.noise(Vector((x * .5, y * .5, 1))) > -0.2: put(pine, (x, y, z - 0.03), rnd.uniform(0.20, 0.34), rnd.uniform(0, 6))
camera((-2.6, -27, 8.4), (0.0, 1.0, 2.35), 46)
save(render('chapter-mountain'), 'chapter-mountain', quality=82, size=(720, 427))
