"""The ground that moves: a block between two that stay, for the diagram of the second echo (scenes.tsx, MotionScene).
1 unit here = 10 units of the drawing; the surface line is z = 0. Three pictures, so the page can move the middle one."""
from kit import *

EL = math.radians(12)
WHAT = [('ground-moves', (112, 248), True), ('ground-left', (0, 109), False), ('ground-right', (251, 279), False)]
for name, (a, b), moves in WHAT:
    rnd = random.Random(5)
    w, H = b - a, 100
    reset(round(w * 6), H * 6, samples=110, exposure=0.3)
    world((0.10, 0.15, 0.26), 0.8)
    sun(44, -128, 3.4, (1.0, 0.93, 0.82), 1.5)
    area((8, 26, 16), (0, 0, 0), 14, 2200, (0.45, 0.66, 1.0))
    area((-20, -22, 10), (0, 0, 0), 16, 1100, (0.95, 0.96, 1.0))
    W, D = w / 10, 7.0
    k = 1.0 if moves else 0.42
    z = 0.0
    for h, c in [(0.45, (0.11, 0.075, 0.045)), (1.1, (0.42, 0.17, 0.075)), (0.7, (0.27, 0.13, 0.075)), (1.5, (0.50, 0.23, 0.10)), (0.8, (0.24, 0.13, 0.08)), (3.5, (0.36, 0.17, 0.09))]:
        g = tuple(v * k + (1 - k) * 0.075 for v in c)
        m = mat('s', g, 0.95, spec=0.2); bump(m, 2.6, 0.9, 9); grain(m, 1.2)
        box(0, 0, z - h, W - 0.02, D, h, m, 0.035); z -= h
    grass = mat('grass', (0.10, 0.19, 0.045) if moves else (0.055, 0.085, 0.045), 1.0, spec=0.1); bump(grass, 14, 0.9, 9); grain(grass, 1.4, 0.6, 1.5, (1, 1, 1))
    box(0, 0, 0, W - 0.02, D, 0.10, grass, 0.05)
    leaf = [mat('l%d' % i, c, 0.8, spec=0.2) for i, c in enumerate([(0.07, 0.19, 0.035), (0.11, 0.24, 0.05)])]
    if moves:
        wall = mat('wall', (0.82, 0.78, 0.70), 0.8); roof = mat('roof', (0.40, 0.095, 0.045), 0.75); bump(roof, 9, 0.6, 3, 'ShaderNodeTexVoronoi'); grain(roof, 2.4, 0.7, 1.3, (1, 1, 1)); grain(wall, 1.2, 0.85, 1.12, (1, 1, 1)); lit = mat('lit', (1, .7, .35), 0.5, emit=(1, .46, .10), strength=1.6)
        path = mat('path', (0.36, 0.30, 0.22), 0.95); box(-0.2, -1.4, 0.10, 11.5, 0.7, 0.012, path)
        for x, y, L, Wd, h in [(-2.7, 0.6, 2.5, 2.0, 1.25), (2.0, 0.9, 2.1, 1.8, 1.05), (4.9, 1.6, 1.5, 1.6, 0.95)]:
            box(x, y, 0.08, L, Wd, h, wall, 0.02)
            q = 0.16; t = h + 0.08
            mesh('roof', [(x - L / 2 - q, y - Wd / 2 - q, t), (x + L / 2 + q, y - Wd / 2 - q, t), (x + L / 2 + q, y + Wd / 2 + q, t), (x - L / 2 - q, y + Wd / 2 + q, t), (x - L / 2 - q, y, t + 0.85), (x + L / 2 + q, y, t + 0.85)], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)], roof)
            for s in (-0.27, 0.27): box(x + s * L, y - Wd / 2 - 0.01, 0.5, 0.36, 0.03, 0.42, lit, 0.01)
            box(x, y - Wd / 2 - 0.01, 0.09, 0.34, 0.03, 0.70, roof, 0.01)
    tr = [tree('round', leaf[i % 2], None, 30 + i) for i in range(4)] + [tree('pine', leaf[0], None, 40)]
    for i in range(int(W * (1.5 if moves else 1.1))):
        x, y = rnd.uniform(-W / 2 + 0.4, W / 2 - 0.4), rnd.uniform(-2.9, 3.0)
        if moves and -1.0 > y > -1.9: continue
        if moves and any(abs(x - a_) < 1.8 and y > -0.9 and y < 2.9 for a_ in (-2.7, 2.0, 4.9)): continue
        s = rnd.uniform(0.7, 1.2); put(rnd.choice(tr), (x, y, 0.08), s, rnd.uniform(0, 6))
    mid = (140 - 150) / 10 / math.cos(EL)  # the picture covers svg y 100..200
    camera((0, -50 * math.cos(EL), mid + 50 * math.sin(EL)), (0, 0, mid), ortho=max(W, H / 10))
    save(render(name), name, quality=82, size=(round(w * 5), H * 5))
