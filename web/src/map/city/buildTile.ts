// Everything that happens to one tile, from downloads to finished GPU buffers. Runs in the worker.
import { assemble } from './assemble';
import { packItems, packTrees, type Packed } from './buffers';
import { tileLat, tileMetres } from './constants';
import { paintGroundShadow } from './groundShadow';
import { loadGround, loadPhoto } from './groundTiles';
import { loadMapTile } from './openmap';
import type { BuildingArchive } from './overture';
import type { FittedLine } from './roads';

export interface TileRequest { x: number; y: number; exaggeration: number }
export interface CityTile {
  x: number; y: number;
  /** tile width in metres, and the height (already exaggerated) that mesh heights are counted from */
  side: number; baseZ: number; low: number; high: number;
  vertices: ArrayBuffer; indices: Uint32Array; items: Packed; trees: Packed;
  lines: FittedLine[];
  shadow: Blob | null;
  /** for the card of a clicked building, by building id */
  tops: Float32Array; sources: Uint8Array; names: Record<number, string>;
}

export async function buildTile(archive: BuildingArchive, r: TileRequest, signal: AbortSignal): Promise<CityTile> {
  const { x, y } = r, side = tileMetres(y), lat = tileLat(y);
  const [bytes, mapBytes, terrain, photo] = await Promise.all([
    archive.tile(x, y, signal), loadMapTile(x, y, signal), loadGround(x, y, side, signal), loadPhoto(x, y, side, signal),
  ]);
  const { buildings, own, mesh, placed, items, trees, lines, baseZ } = assemble({ bytes, mapBytes, side, lat, photo, ground: (mx, my) => terrain(mx, my) * r.exaggeration });
  const drawn = placed.filter((p) => !p.building.outside), ours = buildings.slice(0, own);
  const shadow = drawn.length || trees.length ? await paintGroundShadow(drawn, trees, side) : null;
  const names: Record<number, string> = {};
  ours.forEach((b, i) => { if (b.name) names[i] = b.name; });
  const { vertices, indices } = mesh.done();
  return {
    x, y, side, baseZ, low: Math.min(mesh.low, 0), high: Math.max(mesh.high, 0), vertices, indices,
    items: packItems(items, side), trees: packTrees(trees, side), lines, shadow,
    tops: Float32Array.from(ours, (b) => b.top), sources: Uint8Array.from(ours, (b) => b.source), names,
  };
}
