"""A camera satellite: a telescope that looks straight down, with two solar wings. A type, not a certain spacecraft."""
from kit import *

reset(640, 300, samples=120, exposure=0.0, view='Filmic', look='High Contrast')
world((0.16, 0.22, 0.36), 0.9)
sun(34, -118, 5.2, (1.0, 0.95, 0.88), 0.6)
area((-10, -16, 10), (0, 0, 0), 12, 1700, (0.9, 0.95, 1.0))
area((14, 12, 8), (0, 0, 0), 7, 1800, (0.7, 0.84, 1.0))
white = mat('white', (0.80, 0.82, 0.86), 0.35, 0.1); silver = mat('silver', (0.72, 0.75, 0.80), 0.24, 1.0); dark = mat('dark', (0.02, 0.022, 0.03), 0.3, 0.4)
cell = mat('cell', (0.012, 0.022, 0.10), 0.12, 0.55, spec=0.9); glass = mat('glass', (0.02, 0.06, 0.16), 0.03, 0.3, spec=1.0)
box(0, 0, -0.2, 2.5, 2.3, 2.6, white, 0.12); box(0, 0, 2.4, 1.9, 1.7, 0.3, silver, 0.06); box(0, -1.17, 0.4, 1.5, 0.06, 1.3, silver, 0.05)
tube((0, 0, -0.2), (0, 0, -2.0), 0.98, dark, 48); tube((0, 0, -1.7), (0, 0, -2.08), 1.08, silver, 48); tube((0, 0, -2.0), (0, 0, -2.10), 0.86, glass, 48)
for side in (-1, 1):
    tube((side * 1.2, 0, 1.0), (side * 1.9, 0, 1.0), 0.09, silver)
    for i in range(2):
        x = side * (3.0 + i * 2.2)
        box(x, 0, 0.0, 2.08, 0.07, 2.0, cell, 0.02)
        for k in range(1, 5): box(x - 1.04 + k * 2.08 / 5, -0.045, 0.0, 0.016, 0.012, 2.0, silver)
        for k in range(0, 5): box(x, -0.045, k * 2.0 / 4 - 0.008, 2.08, 0.012, 0.016, silver)
cam = camera((-9, -30, 2.0), (0, 0, 0.25), 70)
cam.rotation_euler.rotate_axis('Z', math.radians(-5))
png = render('camsat')
from PIL import Image
im = Image.open(png); bb = im.getbbox(); m = 6
save(png, 'camsat', quality=88, crop=(max(0, bb[0] - m), max(0, bb[1] - m), min(im.width, bb[2] + m), min(im.height, bb[3] + m)))
