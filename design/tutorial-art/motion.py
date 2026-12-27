"""The ground that sinks, for the diagram of the second echo (scenes.tsx, MotionScene): one long cut through a village
at rest. The page bends it: seen from the side without perspective, sinking is a plain downward shift of each column
of the picture. 1 unit here = 10 units of the drawing; the surface line is z = 0 at y = 140 of the drawing."""
from kit import *

EL = math.radians(12)
A, B, H, X0 = 0, 280, 100, 180  # the picture covers x 0..280 and y 100..200 of the drawing; the bowl is deepest at x = 180
rnd = random.Random(7)
w = B - A
reset(w * 6, H * 6, samples=120, exposure=0.3)
world((0.10, 0.15, 0.26), 0.8)
sun(44, -128, 3.4, (1.0, 0.93, 0.82), 1.5)
area((8, 26, 16), (0, 0, 0), 14, 2200, (0.45, 0.66, 1.0))
area((-20, -22, 10), (0, 0, 0), 16, 1100, (0.95, 0.96, 1.0))
W, D = w / 10, 7.0
sx = lambda svg: (svg - (A + B) / 2) / 10
z = 0.0
for h, c in [(0.45, (0.11, 0.075, 0.045)), (1.1, (0.42, 0.17, 0.075)), (0.7, (0.27, 0.13, 0.075)), (1.5, (0.50, 0.23, 0.10)), (0.8, (0.24, 0.13, 0.08)), (3.5, (0.36, 0.17, 0.09))]:
    m = mat('s', c, 0.95, spec=0.2); bump(m, 2.6, 0.9, 9); grain(m, 1.2)
    box(0, 0, z - h, W + 2, D, h, m, 0.03); z -= h
grass = mat('grass', (0.10, 0.19, 0.045), 1.0, spec=0.1); bump(grass, 14, 0.9, 9); grain(grass, 1.4, 0.6, 1.5, (1, 1, 1))
box(0, 0, 0, W + 2, D, 0.10, grass, 0.05)
leaf = [mat('l%d' % i, c, 0.8, spec=0.2) for i, c in enumerate([(0.07, 0.19, 0.035), (0.11, 0.24, 0.05)])]
wall = mat('wall', (0.82, 0.78, 0.70), 0.8); grain(wall, 1.2, 0.85, 1.12, (1, 1, 1))
roof = mat('roof', (0.40, 0.095, 0.045), 0.75); bump(roof, 9, 0.6, 3, 'ShaderNodeTexVoronoi'); grain(roof, 2.4, 0.7, 1.3, (1, 1, 1))
lit = mat('lit', (1, .7, .35), 0.5, emit=(1, .46, .10), strength=1.6)
path = mat('path', (0.36, 0.30, 0.22), 0.95); box(0, -1.4, 0.10, W + 2, 0.6, 0.012, path)
homes = [(sx(48), 1.3, 1.6, 1.6, 0.95), (sx(133), 1.5, 1.7, 1.7, 1.0), (sx(166), 0.6, 2.4, 2.0, 1.25), (sx(199), 1.0, 2.0, 1.8, 1.05), (sx(232), 1.7, 1.5, 1.6, 0.95)]
for x, y, L, Wd, h in homes:
    box(x, y, 0.08, L, Wd, h, wall, 0.02)
    q = 0.16; t = h + 0.08
    mesh('roof', [(x - L / 2 - q, y - Wd / 2 - q, t), (x + L / 2 + q, y - Wd / 2 - q, t), (x + L / 2 + q, y + Wd / 2 + q, t), (x - L / 2 - q, y + Wd / 2 + q, t), (x - L / 2 - q, y, t + 0.85), (x + L / 2 + q, y, t + 0.85)], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)], roof)
    for s in (-0.27, 0.27): box(x + s * L, y - Wd / 2 - 0.01, 0.5, 0.36, 0.03, 0.42, lit, 0.01)
    box(x, y - Wd / 2 - 0.01, 0.09, 0.34, 0.03, 0.70, roof, 0.01)
tr = [tree('round', leaf[i % 2], None, 30 + i) for i in range(4)] + [tree('pine', leaf[0], None, 40)]
for i in range(int(W * 1.9)):
    x, y = rnd.uniform(-W / 2, W / 2), rnd.uniform(-2.9, 3.0)
    if -1.0 > y > -1.9 or any(abs(x - q[0]) < 1.5 and y > -0.9 for q in homes): continue
    k = rnd.uniform(0.6, 1.15); t = rnd.choice(tr); put(t, (x, y, 0.08 - (0.22 if t is tr[-1] else 0.34) * k), k, rnd.uniform(0, 6))
mid = (140 - 150) / 10 / math.cos(EL)
camera((0, -50 * math.cos(EL), mid + 50 * math.sin(EL)), (0, 0, mid), ortho=W)
save(render('ground'), 'ground', quality=82, size=(w * 5, H * 5))
