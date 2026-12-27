"""A mountain and the line the app measures it along: the picture of the third chapter. The ground has the app's height
zones: farmland, forest, meadow, rock, snow. Nothing inside the mountain is shown, because the tool does not know it."""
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
W, D, Y0 = 19.0, 13.0, -6.0
nx, ny = 420, 290
v = [(-W / 2 + W * i / nx, Y0 + D * j / ny, h(-W / 2 + W * i / nx, Y0 + D * j / ny)) for j in range(ny + 1) for i in range(nx + 1)]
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
# the line the tool measures along: over the ground from west to east, across the summit
xs = [-W / 2 + W * i / nx for i in range(nx + 1)]; hs = [h(x, 0) for x in xs]
edge = mat('edge', (0.9, 0.45, 0.07), 0.6, emit=(1.0, 0.42, 0.04), strength=0.8)
for i in range(0, nx - 1, 2): tube((xs[i], -0.02, hs[i] + 0.05), (xs[i + 2], -0.02, hs[i + 2] + 0.05), 0.05, edge, 6)
base = mat('base', (0.030, 0.031, 0.040), 0.95)
for y in (Y0, Y0 + D): mesh('side', [q for x in xs for q in ((x, y, -0.3), (x, y, h(x, y)))], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(nx)], base)
ys = [Y0 + D * j / ny for j in range(ny + 1)]
for x in (-W / 2, W / 2): mesh('side', [q for y in ys for q in ((x, y, -0.3), (x, y, h(x, y)))], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(ny)], base)
rnd = random.Random(1); leaf = mat('leaf', (0.035, 0.10, 0.03), 0.9, spec=.2); pine = tree('pine', leaf, None, 3)
for _ in range(7000 if not DRAFT else 500):
    x, y = rnd.uniform(-W / 2, W / 2), rnd.uniform(Y0, Y0 + D); z = h(x, y)
    if 0.75 < z < 2.7 and noise.noise(Vector((x * .5, y * .5, 1))) > -0.05: put(pine, (x, y, z - 0.03), rnd.uniform(0.20, 0.34), rnd.uniform(0, 6))
camera((-6.5, -27, 11.5), (0.0, 0.0, 2.35), 45)
save(render('chapter-mountain'), 'chapter-mountain', quality=82, size=(720, 427))
