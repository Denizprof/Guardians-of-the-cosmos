// Small made-up map tiles for the 3D city: written in the real formats (vector tile, PMTiles v3), so the real readers run.
import { gzipSync } from 'node:zlib';
import { PbfWriter } from 'pbf';
import { tileId } from '../../src/map/city/overture';

type Value = string | number | boolean;
export interface Shape { type: 'polygon' | 'line'; /** 0 to 4096, y downwards */ points: [number, number][]; props: Record<string, Value> }

const zigzag = (v: number): number => (v << 1) ^ (v >> 31);

function commands({ type, points }: Shape): number[] {
  const out: number[] = [];
  let [x, y] = [0, 0];
  points.forEach((p, i) => {
    if (i < 2) out.push(i === 0 ? (1 << 3) | 1 : ((points.length - 1) << 3) | 2);
    out.push(zigzag(p[0] - x), zigzag(p[1] - y));
    [x, y] = p;
  });
  return type === 'polygon' ? [...out, (1 << 3) | 7] : out;
}

/** A Mapbox vector tile with the given layers. Polygons must run clockwise as seen on the map. */
export function vectorTile(layers: Record<string, Shape[]>): Uint8Array {
  const tile = new PbfWriter();
  for (const [name, shapes] of Object.entries(layers)) {
    const keys: string[] = [], values: Value[] = [];
    const index = <T,>(list: T[], v: T): number => { const at = list.indexOf(v); return at >= 0 ? at : list.push(v) - 1; };
    tile.writeMessage(3, (_: unknown, layer: PbfWriter) => {
      layer.writeVarintField(15, 2);
      layer.writeStringField(1, name);
      for (const s of shapes) layer.writeMessage(2, (_f: unknown, f: PbfWriter) => {
        f.writePackedVarint(2, Object.entries(s.props).flatMap(([k, v]) => [index(keys, k), index(values, v)]));
        f.writeVarintField(3, s.type === 'polygon' ? 3 : 2);
        f.writePackedVarint(4, commands(s));
      }, null);
      for (const k of keys) layer.writeStringField(3, k);
      for (const v of values) layer.writeMessage(4, (_v: unknown, o: PbfWriter) => {
        if (typeof v === 'string') o.writeStringField(1, v); else if (typeof v === 'number') o.writeDoubleField(3, v); else o.writeBooleanField(7, v);
      }, null);
      layer.writeVarintField(5, 4096);
    }, null);
  }
  return tile.finish();
}

export const square = (x: number, y: number, w: number, h: number, props: Record<string, Value>): Shape => ({ type: 'polygon', points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], props });

interface Row { id: number; run: number; length: number; offset: number }
function directory(rows: readonly Row[]): Buffer {
  const w = new PbfWriter();
  w.writeVarint(rows.length);
  rows.forEach((r, i) => w.writeVarint(r.id - (i ? rows[i - 1].id : 0)));
  rows.forEach((r) => w.writeVarint(r.run));
  rows.forEach((r) => w.writeVarint(r.length));
  rows.forEach((r, i) => w.writeVarint(i && r.offset === rows[i - 1].offset + rows[i - 1].length ? 0 : r.offset + 1));
  return gzipSync(w.finish());
}

/** A PMTiles v3 archive with one leaf directory, like Overture's. */
export function archive(tiles: { z: number; x: number; y: number; data: Uint8Array }[]): Buffer {
  const packed = tiles.map((t) => ({ id: tileId(t.z, t.x, t.y), data: gzipSync(t.data) })).sort((a, b) => a.id - b.id);
  let at = 0;
  const leaf = directory(packed.map((p) => { const row = { id: p.id, run: 1, length: p.data.length, offset: at }; at += p.data.length; return row; }));
  const root = directory([{ id: packed[0].id, run: 0, length: leaf.length, offset: 0 }]);
  const head = Buffer.alloc(127);
  head.write('PMTiles', 0, 'latin1');
  head[7] = 3; head[97] = 2; head[98] = 2; head[99] = 1;
  const leaves = 127 + root.length, data = leaves + leaf.length;
  ([[8, 127], [16, root.length], [40, leaves], [48, leaf.length], [56, data], [64, at]] as const).forEach(([o, v]) => head.writeBigUInt64LE(BigInt(v), o));
  return Buffer.concat([head, root, leaf, ...packed.map((p) => p.data)]);
}

/** The bytes a `Range: bytes=a-b` request asks for. */
export function slice(file: Buffer, range: string): Buffer {
  const m = /^bytes=(\d+)-(\d+)$/.exec(range);
  if (!m) throw new Error(`Unexpected range: ${range}`);
  return file.subarray(Number(m[1]), Number(m[2]) + 1);
}
