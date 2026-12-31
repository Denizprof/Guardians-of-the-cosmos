// From downloaded data to everything that stands in one tile. No browser APIs, so the checks in tests run this very code.
import type { Item, MeshWriter, Tree } from './buffers';
import { buildingItems, plantTrees } from './details';
import { readBuildings, type Building } from './footprints';
import { centroid, type P2 } from './geometry';
import type { Ground, Photo } from './groundTiles';
import { buildMesh, type Placed } from './mesh';
import { readMapTile } from './openmap';
import { fitRoads, type Fit, type FittedLine } from './roads';
import { separate } from './separate';
import { Space } from './space';

export interface TileInput {
  bytes: Uint8Array | null; mapBytes: Uint8Array | null;
  /** tile width in metres, and the latitude of its middle */
  side: number; lat: number;
  ground: Ground; photo: Photo | null;
  /** for an old year: was there a town at this spot (metres from the tile's middle) by then? */
  stood?: (x: number, y: number) => boolean;
}
export interface Scenery {
  /** buildings of this tile first, then those of its neighbours near the border (not drawn) */
  buildings: Building[]; own: number;
  mesh: MeshWriter; placed: Placed[]; items: Item[]; trees: Tree[]; fit: Fit;
  /** the fitted roads and tracks, up to the tile's border */
  lines: FittedLine[];
  baseZ: number;
}

/** The ids drawn into the picking image are 16 bits. */
const MOST_BUILDINGS = 65535;
/** Parts that start higher than this do not stand on the road (balconies, towers, bridges between houses). */
const OVERHEAD = 4;

/** The parts of a line inside the square from -half to half: beyond it, the next tile draws the road at the width it found. */
export function clipLine(pts: readonly P2[], half: number): P2[][] {
  const out: P2[][] = [];
  let open: P2[] | null = null;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k];
    let from = 0, to = 1;
    for (const i of [0, 1]) for (const sign of [1, -1]) {
      const start = half - sign * a[i], change = -sign * (b[i] - a[i]); // room left at a, and how it changes towards b
      if (change === 0) { if (start < 0) to = -1; } else if (change < 0) to = Math.min(to, start / -change); else from = Math.max(from, -start / change);
    }
    if (from >= to) { open = null; continue; }
    const at = (t: number): P2 => (t === 0 ? a : t === 1 ? b : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    if (open && from === 0) open.push(at(to)); else out.push((open = [at(from), at(to)]));
    if (to < 1) open = null;
  }
  return out;
}

export function assemble({ bytes, mapBytes, side, lat, ground, photo, stood }: TileInput): Scenery {
  const read = bytes ? readBuildings(bytes, side) : [];
  const separated = separate(stood ? read.filter((b) => stood(...centroid(b.ring))) : read), ours = separated.filter((b) => !b.outside);
  const buildings = [...ours, ...separated.filter((b) => b.outside)].slice(0, MOST_BUILDINGS);
  const map = readMapTile(mapBytes, side), baseZ = ground(0, 0);
  // upper parts keep their place in the list, but are fitted as "fixed": they do not touch the street
  const listed = buildings.map((b, i) => ({ b, i })), standing = listed.filter(({ b }) => b.base < OVERHEAD), above = listed.filter(({ b }) => b.base >= OVERHEAD);
  const fitted = fitRoads(map.roads, standing.map(({ b }) => ({ ring: b.ring, holes: b.holes, fixed: b.landmark })), side / 2);
  const fit: Fit = {
    ...fitted,
    outlines: [...fitted.outlines.map((o) => ({ ...o, source: standing[o.source].i })), ...above.map(({ b, i }) => ({ ring: b.ring, holes: b.holes, fixed: true, source: i, passed: false }))],
  };
  const { mesh, placed } = buildMesh({ fit, buildings, ground, photo, side, baseZ });
  const space = new Space(placed, fit, side / 2), items = buildingItems(placed, lat, space), trees = plantTrees(photo, space, map.water, ground, side, baseZ);
  const lines = fit.lines.flatMap((l) => clipLine(l.pts, side / 2).map((pts) => ({ ...l, pts })));
  return { buildings, own: Math.min(ours.length, MOST_BUILDINGS), mesh, placed, items, trees, fit, lines, baseZ };
}
