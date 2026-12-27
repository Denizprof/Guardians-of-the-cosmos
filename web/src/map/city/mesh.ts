// Turns fitted outlines into one mesh per tile: walls, roofs, domes and gateways.
import earcut from 'earcut';
import { KIND } from './constants';
import { MeshWriter, type P3, type Skin } from './buffers';
import type { Building } from './footprints';
import { area, centroid, Grid, insetRing, perimeter, pointInRing, pointSegment, ringBox, signedArea, type P2 } from './geometry';
import type { Ground, Photo, Rgb } from './groundTiles';
import { chance, flatColour, floorsOf, isIndustrial, roofOf, SEEDS, tileColour, wallColour, type RoofShape } from './look';
import type { Fit, FittedLine } from './roads';

/** One wall that balconies may hang on. */
export interface OpenWall { a: P2; b: P2; length: number; street: boolean }
/** What the details step needs to know about a finished building. */
export interface Placed {
  id: number; ring: P2[]; building: Building; seed: number; ground: number; eave: number; top: number; floors: number;
  shape: RoofShape; ridge: [P2, P2] | null; walls: OpenWall[]; colour: Rgb; plain: boolean;
}

const PARAPET = 0.55;
const EAVES = 0.4;
/** The roof starts this far above the wall: on a gentle slope the wall would otherwise come through the tiles. */
const ABOVE_WALL = 0.03;
const SHOP_STREETS = new Set(['primary', 'secondary', 'tertiary', 'pedestrian', 'minor', 'busway']);
const LEAD: Rgb = [148, 157, 164];

const unit = (v: P3): P3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const faceNormal = (a: P3, b: P3, c: P3): P3 => {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
};
const circle = (c: P2, r: number, n: number): P2[] => Array.from({ length: n }, (_, k) => [c[0] + r * Math.cos((k / n) * 2 * Math.PI), c[1] + r * Math.sin((k / n) * 2 * Math.PI)]);

/** The two ends of a hipped roof's ridge, along the building's long axis. */
function ridgeOf(r: readonly P2[]): [P2, P2] {
  let best = 0, axis: P2 = [1, 0];
  r.forEach((p, k) => { const q = r[(k + 1) % r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; axis = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; } });
  const range = (d: P2) => { const v = r.map((p) => p[0] * d[0] + p[1] * d[1]); return [Math.min(...v), Math.max(...v)]; };
  let across: P2 = [-axis[1], axis[0]], [a0, a1] = range(axis), [b0, b1] = range(across);
  if (b1 - b0 > a1 - a0) { [a0, a1, b0, b1] = [b0, b1, a0, a1]; [axis, across] = [across, axis]; }
  const inset = (b1 - b0) / 2, mid = (b0 + b1) / 2, at = (t: number): P2 => [axis[0] * t + across[0] * mid, axis[1] * t + across[1] * mid];
  return [at(a0 + inset), at(a1 - inset)];
}

export interface Scene { fit: Fit; buildings: readonly Building[]; ground: Ground; photo: Photo | null; side: number; baseZ: number }

/** Finds which walls touch a neighbour (no windows there) and which face a street (shops there). */
function surroundings(scene: Scene) {
  const { fit } = scene, houses = new Grid(30), streets = new Grid(40);
  const segs: { a: P2; b: P2; line: FittedLine }[] = [];
  fit.outlines.forEach((o, i) => houses.add(i, ringBox(o.ring)));
  for (const line of fit.lines) for (let k = 1; k < line.pts.length; k++) streets.add(segs.push({ a: line.pts[k - 1], b: line.pts[k], line }) - 1, ringBox([line.pts[k - 1], line.pts[k]]));
  return {
    touches: (self: number, p: P2, height: number) => houses.near([p[0], p[1], p[0], p[1]]).some((i) => i !== self && scene.buildings[fit.outlines[i].source].top > height * 0.4 && pointInRing(p, fit.outlines[i].ring)),
    street: (p: P2) => { let best: FittedLine | null = null; for (const i of streets.near([p[0], p[1], p[0], p[1]], 8)) { const s = segs[i]; if (SHOP_STREETS.has(s.line.cls) && pointSegment(p, s.a, s.b) < s.line.width / 2 + 5) { if (!best || s.line.width > best.width) best = s.line; } } return best; },
  };
}

export function buildMesh(scene: Scene): { mesh: MeshWriter; placed: Placed[] } {
  const { fit, buildings, side, baseZ } = scene, mesh = new MeshWriter(), placed: Placed[] = [], around = surroundings(scene);
  const groundAt = (p: P2) => scene.ground(p[0], p[1]) - baseZ;
  // all parts of one landmark stand on the same level
  const level = new Map<string, { sum: number; n: number }>();
  const group = (b: Building) => (b.landmark && b.name ? b.name : '');
  for (const o of fit.outlines) { const g = group(buildings[o.source]); if (g) { const l = level.get(g) ?? { sum: 0, n: 0 }; level.set(g, { sum: l.sum + groundAt(centroid(o.ring)), n: l.n + 1 }); } }
  const half = side / 2 - 0.05, atBorder = (a: P2, b: P2) => [0, 1].some((k) => Math.abs(a[k]) > half && Math.abs(b[k]) > half && a[k] * b[k] > 0);

  fit.outlines.forEach((o, index) => {
    const b = buildings[o.source], id = o.source, look = b.look, seed = Math.floor(chance(look) * SEEDS);
    const centre = centroid(o.ring), footprint = area(o.ring);
    const round = b.landmark && (4 * Math.PI * footprint) / perimeter(o.ring) ** 2 > 0.8 && o.ring.length > 5;
    // parts of one building never share a wall exactly: two surfaces in one place would flicker
    const shy = b.landmark ? 0.02 + chance(index, 5) * 0.12 : 0;
    const full = round ? circle(centre, Math.sqrt(footprint / Math.PI), 24) : o.ring;
    const ring = shy ? insetRing(full, shy) : full, holes = shy ? o.holes.map((h) => insetRing(h, shy)) : o.holes;
    if (signedArea(ring) <= 0.05) return;
    const photo = b.landmark || b.cut ? null : scene.photo?.roof(ring) ?? null;
    const roof = roofOf(b, ring, photo), shared = level.get(group(b));
    const corners = ring.map(groundAt), mean = (v: number[]) => v.reduce((s, n) => s + n, 0) / v.length;
    // the halves of a cut building meet at the border, so both take their level from there
    const seam = b.cut ? ring.filter((p) => Math.max(Math.abs(p[0]), Math.abs(p[1])) > half).map(groundAt) : [];
    const ground = shared ? shared.sum / shared.n : mean(seam.length ? seam : corners);
    const top = ground + b.top + (b.source && (roof.shape === 'hipped' || roof.shape === 'sloped') ? roof.rise * 0.5 : 0);
    const eave = roof.shape === 'flat' || roof.shape === 'centralDome' ? top : Math.max(ground + b.base + 0.1, top - roof.rise);
    const foot = b.base > 0 ? ground + b.base : Math.min(ground, ...corners) - 1.5;
    const height = eave - ground - b.base, floors = floorsOf(height), industrial = !b.landmark && isIndustrial(b, b.cut ? 0 : footprint);
    const compact = (4 * Math.PI * footprint) / perimeter(o.ring) ** 2;
    // modern high-rises get a glass front; a tall round tower is an old stone one (Galata)
    const tower = !b.cut && b.top > 30 && compact > 0.88 && o.ring.length > 6, glass = !b.landmark && !industrial && !tower && b.top > 48;
    const colour = wallColour({ landmark: b.landmark || tower }, look);
    if (b.outside) { placed.push({ id, ring, building: b, seed, ground, eave, top, floors, shape: roof.shape, ridge: null, walls: [], colour, plain: true }); return; }
    const skin = (kind: number, rgb: Rgb, length = 0): Skin => ({ kind, rgb, id, source: b.source, seed, length, height });

    const walls: OpenWall[] = [];
    for (const r of [ring, ...holes]) for (let k = 0; k < r.length; k++) {
      const a = r[k], c = r[(k + 1) % r.length], length = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (length < 0.04 || (b.cut && atBorder(a, c))) continue;
      const n: P3 = [(c[1] - a[1]) / length, (a[0] - c[0]) / length, 0], mid: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
      const out = (d: number): P2 => [mid[0] + n[0] * d, mid[1] + n[1] * d];
      let kind: number = b.landmark || tower ? KIND.stone : industrial ? KIND.industrial : glass ? KIND.glass : KIND.wall;
      if (kind === KIND.wall) {
        const street = around.street(out(3));
        if (around.touches(index, out(0.9), b.top)) kind = KIND.blank;
        else {
          const busy = street ? (street.cls === 'minor' ? 0.35 : 0.8) : 0;
          if (floors >= 3 && length > 3.5 && (chance(look, 4) < busy || (street && /retail|commercial/.test(b.cls)))) kind = KIND.shop;
          walls.push({ a, b: c, length, street: !!street });
        }
      }
      const s = skin(kind, colour, length), z0 = foot - ground - b.base;
      mesh.quad([[a[0], a[1], foot], [c[0], c[1], foot], [c[0], c[1], eave], [a[0], a[1], eave]], n, [[0, z0], [length, z0], [length, height], [0, height]], s);
    }

    const cap = (outer: P2[], inner: P2[][], z: number, s: Skin) => {
      const all = [outer, ...inner].flat(), starts: number[] = [];
      let n = outer.length;
      for (const h of inner) { starts.push(n); n += h.length; }
      const first = all.map((p) => mesh.vertex([p[0], p[1], z], [0, 0, 1], p[0] - centre[0], p[1] - centre[1], s)), t = earcut(all.flat(), starts);
      for (let k = 0; k < t.length; k += 3) mesh.triangle(first[t[k]], first[t[k + 1]], first[t[k + 2]]);
    };
    const dome = (c: P2, radius: number, z: number, rise: number) => {
      const n = radius < 1.2 ? 8 : radius < 4 ? 14 : 24, m = radius < 1.2 ? 3 : 6, s = skin(KIND.lead, LEAD);
      const rows = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_x, j) => {
        const t = (i / m) * (Math.PI / 2), p = (j / n) * 2 * Math.PI, w = Math.cos(t);
        return mesh.vertex([c[0] + radius * w * Math.cos(p), c[1] + radius * w * Math.sin(p), z + rise * Math.sin(t)], unit([w * Math.cos(p) * rise, w * Math.sin(p) * rise, Math.sin(t) * radius]), (j / n) * 24, 0, s);
      }));
      for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { mesh.triangle(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1]); mesh.triangle(rows[i][j], rows[i + 1][j + 1], rows[i + 1][j]); }
    };
    /** A sloping face between a wall's edge and one or two higher points; u runs along the eaves, v up the slope. */
    const slope = (a: P3, c: P3, hi: P3[], s: Skin) => {
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, d: P2 = [(c[0] - a[0]) / l, (c[1] - a[1]) / l], n = faceNormal(a, c, hi[0]);
      const pts = [a, c, ...hi], uv = pts.map((p): P2 => [(p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1], Math.hypot((p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0], p[2] - a[2])]);
      const k = pts.map((p, i) => mesh.vertex(p, n, uv[i][0], uv[i][1], s));
      mesh.triangle(k[0], k[1], k[2]);
      if (hi.length > 1) mesh.triangle(k[0], k[2], k[3]);
    };

    let ridge: [P2, P2] | null = null;
    const tile = skin(b.landmark ? KIND.lead : KIND.tiles, b.landmark ? LEAD : tileColour(photo, look));
    const flat = skin(roof.tiled ? KIND.tiles : KIND.flatRoof, roof.tiled ? tileColour(photo, look) : b.landmark ? [176, 172, 160] : flatColour(photo, look));
    if (roof.shape === 'hipped' || roof.shape === 'pyramid') {
      ridge = roof.shape === 'pyramid' ? [centre, centre] : ridgeOf(ring);
      const [p, q] = ridge, wide = b.landmark ? ring : insetRing(ring, -EAVES), z = eave + ABOVE_WALL;
      const nearest = (v: P2) => (Math.hypot(v[0] - p[0], v[1] - p[1]) <= Math.hypot(v[0] - q[0], v[1] - q[1]) ? p : q);
      wide.forEach((v, k) => {
        const w = wide[(k + 1) % wide.length], hv = nearest(v), hw = nearest(w);
        slope([v[0], v[1], z], [w[0], w[1], z], hv === hw ? [[hw[0], hw[1], top]] : [[hw[0], hw[1], top], [hv[0], hv[1], top]], tile);
      });
    } else if (roof.shape === 'sloped') {
      const wide = insetRing(ring, -EAVES), run = Math.min(((2 * footprint) / perimeter(ring)) * 0.7, 4), inner = insetRing(ring, run), ok = signedArea(inner) > footprint * 0.05 && inner.every((p) => pointInRing(p, ring));
      if (ok && !holes.length) {
        wide.forEach((v, k) => { const j = (k + 1) % wide.length, w = wide[j]; slope([v[0], v[1], eave + ABOVE_WALL], [w[0], w[1], eave + ABOVE_WALL], [[inner[j][0], inner[j][1], top], [inner[k][0], inner[k][1], top]], tile); });
        cap(inner, [], top, tile);
      } else cap(ring, holes, eave, tile);
    } else if (roof.shape === 'dome') dome(centre, Math.sqrt(footprint / Math.PI), eave, roof.rise);
    else {
      cap(ring, holes, b.landmark || height < 4 || roof.tiled ? eave : eave - PARAPET, flat);
      if (roof.shape === 'centralDome') {
        const radius = Math.min(9, Math.sqrt(footprint) * 0.34), drum = circle(centre, radius, 24), s = skin(KIND.lead, LEAD);
        drum.forEach((v, k) => { const w = drum[(k + 1) % 24], m = unit([v[0] + w[0] - 2 * centre[0], v[1] + w[1] - 2 * centre[1], 0]); mesh.quad([[v[0], v[1], eave], [w[0], w[1], eave], [w[0], w[1], eave + 1.5], [v[0], v[1], eave + 1.5]], m, [[0, 0], [1, 0], [1, 1], [0, 1]], s); });
        dome(centre, radius, eave + 1.5, radius * 0.85);
      }
    }
    placed.push({ id, ring, building: b, seed, ground, eave, top, floors, shape: roof.shape, ridge, walls, colour, plain: b.landmark || industrial || glass || tower });
  });

  for (const g of fit.gates) {
    const o = fit.outlines[g.outline], b = buildings[o.source], h = Math.min(4.4, b.top - 1);
    if (h < 2.4 || b.base > 0 || b.outside) continue;
    const n: P3 = [g.dir[1], -g.dir[0], 0], z = groundAt(g.at), w = g.width / 2;
    const at = (t: number, up: number): P3 => [g.at[0] + g.dir[0] * t + n[0] * 0.08, g.at[1] + g.dir[1] * t + n[1] * 0.08, z + up];
    mesh.quad([at(-w, -0.6), at(w, -0.6), at(w, h), at(-w, h)], n, [[0, -0.6], [g.width, -0.6], [g.width, h], [0, h]], { kind: KIND.gate, rgb: [120, 110, 98], id: o.source, source: b.source, seed: 0, length: g.width, height: h });
  }
  return { mesh, placed };
}
