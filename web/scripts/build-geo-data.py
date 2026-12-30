#!/usr/bin/env python3
"""Builds the geography-class files in public/data from downloaded open data.

Run: python3 -I scripts/build-geo-data.py <folder with the downloads> public/data
Downloads: Natural Earth (public domain) ne_50m_admin_0_countries, ne_50m_populated_places,
ne_10m_rivers_lake_centerlines, ne_50m_lakes (.json); mledoze/countries countries.json (ODbL) as
mledoze.json; Koeppen-Geiger-ASCII.zip (Kottek et al. 2006) as koppen.zip.
"""
import io, json, math, sys, zipfile
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
load = lambda n: json.load(open(f'{src}/{n}.json', encoding='utf-8'))
def rnd(c, p=2):
    if isinstance(c[0], (int, float)):
        return [round(c[0], p), round(c[1], p)]
    return [rnd(x, p) for x in c]
def save(name, features):
    json.dump({'type': 'FeatureCollection', 'features': features}, open(f'{out}/{name}', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(name, len(features))
feat = lambda props, geom: {'type': 'Feature', 'properties': props, 'geometry': {'type': geom['type'], 'coordinates': rnd(geom['coordinates'])}}

info = {c['cca3']: c for c in load('mledoze')}
info['KOS'] = info.get('UNK', {})
capitals = {}
for f in load('ne_50m_populated_places')['features']:
    p = f['properties']
    if p.get('ADM0CAP') == 1:
        capitals.setdefault(p['ADM0_A3'], [p['NAME_EN'] or p['NAME'], p.get('NAME_TR') or p['NAME']])
countries = []
for f in load('ne_50m_admin_0_countries')['features']:
    p = f['properties']
    code = p['ADM0_A3']
    m = info.get(code) or info.get(p.get('ISO_A3_EH')) or {}
    countries.append(feat({
        'c': m.get('cca3', code), 'en': p['NAME_EN'] or p['NAME'], 'tr': p.get('NAME_TR') or p['NAME'],
        'cap': capitals.get(code), 'pop': int(p['POP_EST']), 'year': int(p.get('POP_YEAR') or 0),
        'area': round(m['area']) if m.get('area', 0) > 0 else None,
        'lang': list((m.get('languages') or {}).items())[:4], 'n': m.get('borders', []),
    }, f['geometry']))
save('countries.json', countries)

in_turkey = lambda coords: any(26 <= x <= 45 and 36 <= y <= 42.2 for x, y in coords)
flat = lambda g: [pt for part in (g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]) for pt in part]
land = []
for f in load('ne_10m_rivers_lake_centerlines')['features']:
    p, g = f['properties'], f['geometry']
    if g and p.get('name') and (p.get('scalerank', 9) <= 4 or (p.get('scalerank', 9) <= 8 and in_turkey(flat(g)))):
        land.append(feat({'k': 'river', 'en': p.get('name_en') or p['name'], 'tr': p.get('name_tr') or p['name']}, g))
for f in load('ne_50m_lakes')['features']:
    p = f['properties']
    ring = f['geometry']['coordinates'][0] if f['geometry']['type'] == 'Polygon' else f['geometry']['coordinates'][0][0]
    if p.get('name') and (p.get('scalerank', 9) <= 2 or in_turkey(ring)):
        land.append(feat({'k': 'lake', 'en': p.get('name_en') or p['name'], 'tr': p.get('name_tr') or p['name']}, f['geometry']))
# Natural Earth has a broken letter or no Turkish name for these.
FIX = {'Kiz?lirmak': ('Kızılırmak', 'Kızılırmak'), 'Byk Menderes': ('Büyük Menderes', 'Büyük Menderes'), 'Byk\x00': ('', ''), 'Firat': ('Euphrates', 'Fırat'),
       'Al Furat': ('Euphrates', 'Fırat'), 'Euphrates': ('Euphrates', 'Fırat'), 'Tigris': ('Tigris', 'Dicle'), 'Dicle': ('Tigris', 'Dicle'),
       'Maritsa': ('Maritsa', 'Meriç'), 'Van': ('Lake Van', 'Van Gölü'), 'Tuz': ('Lake Tuz', 'Tuz Gölü'), 'Nile': ('Nile', 'Nil'), 'Blue Nile': ('Blue Nile', 'Mavi Nil')}
for f in land:
    p = f['properties']
    for en, pair in FIX.items():
        if p['en'] == en or p['en'].replace('\x81', '').replace('ü', '') == en:
            p['en'], p['tr'] = pair
            break
PEAKS = [  # name, Turkish name, latitude, longitude, height in metres
    ('Mount Ağrı', 'Ağrı Dağı', 39.70, 44.30, 5137), ('Uludoruk', 'Uludoruk', 37.49, 44.00, 4135), ('Süphan', 'Süphan Dağı', 38.93, 42.83, 4058),
    ('Kaçkar', 'Kaçkar Dağı', 40.83, 41.16, 3937), ('Erciyes', 'Erciyes Dağı', 38.53, 35.45, 3917), ('Demirkazık', 'Demirkazık', 37.80, 35.17, 3756),
    ('Hasan', 'Hasan Dağı', 38.13, 34.17, 3268), ('Nemrut', 'Nemrut Dağı', 38.65, 42.23, 2948), ('Uludağ', 'Uludağ', 40.07, 29.22, 2543), ('Ida', 'Kaz Dağı', 39.70, 26.87, 1774),
    ('Everest', 'Everest', 27.99, 86.93, 8849), ('K2', 'K2', 35.88, 76.51, 8611), ('Aconcagua', 'Aconcagua', -32.65, -70.01, 6961), ('Denali', 'Denali', 63.07, -151.01, 6190),
    ('Kilimanjaro', 'Kilimanjaro', -3.07, 37.35, 5895), ('Elbrus', 'Elbruz', 43.35, 42.44, 5642), ('Damavand', 'Demavend', 35.96, 52.11, 5610), ('Mont Blanc', 'Mont Blanc', 45.83, 6.86, 4806),
    ('Vinson', 'Vinson', -78.53, -85.62, 4892), ('Puncak Jaya', 'Puncak Jaya', -4.08, 137.16, 4884), ('Fuji', 'Fuji Dağı', 35.36, 138.73, 3776), ('Etna', 'Etna', 37.75, 14.99, 3357), ('Olympus', 'Olimpos', 40.09, 22.36, 2917),
]
for en, tr, lat, lon, h in PEAKS:
    land.append({'type': 'Feature', 'properties': {'k': 'peak', 'en': f'{en} {h} m', 'tr': f'{tr} {h} m'}, 'geometry': {'type': 'Point', 'coordinates': [lon, lat]}})
save('landforms.json', land)

# Climate zones: one colour per class, drawn in the Mercator shape the map expects (85°S to 85°N).
COLORS = json.load(open(f'{__file__.rsplit("/", 1)[0]}/../src/geo/koppen.json'))
cells = {}
with zipfile.ZipFile(f'{src}/koppen.zip') as z:
    for line in io.TextIOWrapper(z.open(z.namelist()[0]), 'latin-1'):
        parts = line.split()
        if len(parts) == 3 and parts[2] in COLORS:
            cells[(int((float(parts[1]) + 180) * 2), int((float(parts[0]) + 90) * 2))] = parts[2]
codes = list(COLORS)
size = 1440
img = Image.new('P', (size, size), 0)
palette = [0, 0, 0]
for c in codes:
    palette += [int(COLORS[c][i:i + 2], 16) for i in (1, 3, 5)]
img.putpalette(palette)
top = math.log(math.tan(math.pi / 4 + math.radians(85) / 2))
px = img.load()
for y in range(size):
    lat = math.degrees(2 * math.atan(math.exp(top * (1 - 2 * (y + 0.5) / size))) - math.pi / 2)
    row = int((lat + 90) * 2)
    for x in range(size):
        c = cells.get((x * 720 // size, row))
        if c:
            px[x, y] = codes.index(c) + 1
img.save(f'{out}/koppen.png', transparency=0, optimize=True)
print('koppen.png', len(cells))
