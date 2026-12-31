// Reads single tiles out of Overture's 180 GB buildings archive (PMTiles v3) with HTTP range requests.
import { TILE_ZOOM } from './constants';

const BUCKET = 'https://overturemaps-extras-us-west-2.s3.amazonaws.com';

/** The newest release in a bucket listing. Overture deletes a release after about two months, so none is hard-coded. */
export function newestRelease(xml: string): string {
  const all = [...xml.matchAll(/<Prefix>tiles\/(\d{4}-\d{2}-\d{2}\.\d+)\/<\/Prefix>/g)].map((m) => m[1]).sort();
  const last = all[all.length - 1];
  if (!last) throw new Error('No Overture release found');
  return last;
}

export async function findArchive(): Promise<string> {
  const res = await fetch(`${BUCKET}/?list-type=2&prefix=tiles/&delimiter=/`);
  if (!res.ok) throw new Error(`Overture release list: HTTP ${res.status}`);
  return `${BUCKET}/tiles/${newestRelease(await res.text())}/buildings.pmtiles`;
}

/** Position of a tile along the archive's Hilbert curve. */
export function tileId(z: number, x: number, y: number): number {
  let id = (4 ** z - 1) / 3;
  for (let s = 2 ** (z - 1), px = x, py = y; s >= 1; s /= 2) {
    const rx = px & s ? 1 : 0, ry = py & s ? 1 : 0;
    id += s * s * ((3 * rx) ^ ry);
    px &= s - 1; py &= s - 1;
    if (!ry) { if (rx) { px = s - 1 - px; py = s - 1 - py; } [px, py] = [py, px]; }
  }
  return id;
}

export interface Entry { id: number; offset: number; length: number; run: number }

/** A PMTiles directory: columns of variable-length integers. */
export function readDirectory(b: Uint8Array): Entry[] {
  let p = 0;
  const next = () => { let v = 0, mul = 1, x: number; do { x = b[p++]; v += (x & 127) * mul; mul *= 128; } while (x & 128); return v; };
  const n = next(), ids: number[] = [], runs: number[] = [], lengths: number[] = [], out: Entry[] = [];
  for (let i = 0, id = 0; i < n; i++) ids.push((id += next()));
  for (let i = 0; i < n; i++) runs.push(next());
  for (let i = 0; i < n; i++) lengths.push(next());
  for (let i = 0; i < n; i++) { const o = next(); out.push({ id: ids[i], run: runs[i], length: lengths[i], offset: o === 0 && i ? out[i - 1].offset + out[i - 1].length : o - 1 }); }
  return out;
}

/** The entry that covers a tile: a run of tiles, or (run 0) a deeper directory. */
export function findEntry(dir: readonly Entry[], id: number): Entry | null {
  let lo = 0, hi = dir.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (dir[mid].id <= id) lo = mid; else hi = mid - 1; }
  const e = dir[lo];
  return e && e.id <= id && (e.run === 0 || id < e.id + e.run) ? e : null;
}

async function gunzip(b: ArrayBuffer): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

export class BuildingArchive {
  private head: Promise<{ root: Entry[]; leaves: number; data: number }> | null = null;
  private readonly dirs = new Map<number, Promise<Entry[]>>();
  constructor(private readonly url: string) {}

  private async bytes(offset: number, length: number, signal?: AbortSignal): Promise<ArrayBuffer> {
    const res = await fetch(this.url, { headers: { Range: `bytes=${offset}-${offset + length - 1}` }, signal });
    if (res.status !== 206) throw new Error(`Overture buildings: HTTP ${res.status}`);
    return res.arrayBuffer();
  }

  private open() {
    return (this.head ??= (async () => {
      const h = new DataView(await this.bytes(0, 127)), num = (o: number) => Number(h.getBigUint64(o, true));
      if (h.getUint8(0) !== 0x50 || h.getUint8(7) !== 3 || h.getUint8(97) !== 2 || h.getUint8(98) !== 2) throw new Error('Overture buildings: unknown file format');
      return { root: readDirectory(await gunzip(await this.bytes(num(8), num(16)))), leaves: num(40), data: num(56) };
    })().catch((e: unknown) => { this.head = null; throw e; }));
  }

  /** The decoded tile, or null where there are no buildings. Kept on the computer: the next visit needs no download. */
  async tile(x: number, y: number, signal?: AbortSignal): Promise<Uint8Array | null> {
    const key = `${this.url}?tile=${x}-${y}`;
    const store = await globalThis.caches?.open('gsar-city-1').catch(() => undefined);
    const kept = await store?.match(key).catch(() => undefined);
    if (kept) return new Uint8Array(await kept.arrayBuffer());
    const bytes = await this.download(x, y, signal);
    if (store && bytes) {
      await store.put(key, new Response(bytes.slice())).catch(() => {}); // a full disk must not break the city
      const keys = await store.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - 120)).map((k) => store.delete(k)));
    }
    return bytes;
  }

  private async download(x: number, y: number, signal?: AbortSignal): Promise<Uint8Array | null> {
    const { root, leaves, data } = await this.open(), id = tileId(TILE_ZOOM, x, y);
    let e = findEntry(root, id);
    for (let depth = 0; e && e.run === 0 && depth < 4; depth++) {
      const { offset, length } = e;
      let dir = this.dirs.get(offset);
      if (!dir) {
        dir = this.bytes(leaves + offset, length).then(gunzip).then(readDirectory);
        this.dirs.set(offset, dir);
        dir.catch(() => this.dirs.delete(offset));
      }
      e = findEntry(await dir, id);
    }
    return e?.run ? gunzip(await this.bytes(data + e.offset, e.length, signal)) : null;
  }
}
