// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BuildingArchive, findArchive, findEntry, newestRelease, readDirectory, tileId } from '../../../src/map/city/overture';
import { readBuildings } from '../../../src/map/city/footprints';
import { SOURCE } from '../../../src/map/city/constants';
import { archive, slice, square, vectorTile } from '../../fixtures/cityTiles';

const LIST = (...r: string[]) => `<ListBucketResult>${r.map((v) => `<CommonPrefixes><Prefix>tiles/${v}/</Prefix></CommonPrefixes>`).join('')}</ListBucketResult>`;
/** Answers range requests from a file, and counts them. */
function serve(file: Buffer) {
  const ask = vi.fn(async (_url: string, o?: RequestInit) => new Response(new Uint8Array(slice(file, new Headers(o?.headers).get('Range')!)), { status: 206 }));
  vi.stubGlobal('fetch', ask);
  return ask;
}
afterEach(() => vi.unstubAllGlobals());

describe('finding the newest Overture release', () => {
  it('takes the latest date and, on one date, the latest version', () => {
    expect(newestRelease(LIST('2026-11-18.0', '2026-12-16.1', '2026-12-16.0'))).toBe('2026-12-16.1');
  });
  it('says so when the list is empty or the service fails', async () => {
    expect(() => newestRelease(LIST())).toThrow('No Overture release found');
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
    await expect(findArchive()).rejects.toThrow('HTTP 503');
  });
  it('builds the address of the buildings file', async () => {
    vi.stubGlobal('fetch', async () => new Response(LIST('2026-12-16.0')));
    expect(await findArchive()).toMatch(/\/tiles\/2026-12-16\.0\/buildings\.pmtiles$/);
  });
});

describe('PMTiles directory', () => {
  it('numbers tiles as the PMTiles specification does', () => {
    expect([[0, 0, 0], [1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0], [2, 0, 0]].map(([z, x, y]) => tileId(z, x, y))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(tileId(12, 3423, 1763)).toBe(19078479);
  });
  it('every tile of a zoom has its own number', () => {
    const ids = Array.from({ length: 32 * 32 }, (_, k) => tileId(5, k % 32, k >> 5));
    expect(new Set(ids).size).toBe(1024);
    expect([Math.min(...ids), Math.max(...ids)]).toEqual([(4 ** 5 - 1) / 3, (4 ** 6 - 1) / 3 - 1]);
  });
  it('reads multi-byte numbers and offsets that follow on', () => {
    // two entries: ids 300 and 305, runs 1 and 2, lengths 200 and 7, offsets 9 and "right after"
    const dir = readDirectory(Uint8Array.from([2, 0xac, 2, 5, 1, 2, 0xc8, 1, 7, 10, 0]));
    expect(dir).toEqual([{ id: 300, run: 1, length: 200, offset: 9 }, { id: 305, run: 2, length: 7, offset: 209 }]);
    expect([299, 300, 301, 305, 306, 307].map((id) => findEntry(dir, id)?.id ?? null)).toEqual([null, 300, null, 305, 305, null]);
    expect(findEntry([], 5)).toBeNull();
  });
});

describe('reading a tile', () => {
  const data = vectorTile({ building: [square(1000, 1000, 40, 40, { id: 'a', height: 21 })] });
  const file = archive([{ z: 14, x: 9511, y: 6142, data }, { z: 14, x: 9530, y: 6142, data }]);
  it('returns the tile, or null where there is none, and keeps the directories', async () => {
    const ask = serve(file), a = new BuildingArchive('x');
    expect(Buffer.from((await a.tile(9511, 6142))!)).toEqual(Buffer.from(data));
    expect(ask).toHaveBeenCalledTimes(4); // header, root, leaf, tile
    expect(await a.tile(9530, 6142)).not.toBeNull();
    expect(ask).toHaveBeenCalledTimes(5);
    expect(await a.tile(9512, 6142)).toBeNull();
  });
  it('recovers after a failed first request', async () => {
    const a = new BuildingArchive('x');
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    await expect(a.tile(9511, 6142)).rejects.toThrow('HTTP 500');
    serve(file);
    expect(await a.tile(9511, 6142)).not.toBeNull();
  });
  it('refuses a file in another format', async () => {
    const other = Buffer.from(file);
    other[7] = 4;
    serve(other);
    await expect(new BuildingArchive('x').tile(9511, 6142)).rejects.toThrow('unknown file format');
  });
});

describe('buildings of a tile', () => {
  const SIDE = 1850;
  const read = (...s: ReturnType<typeof square>[]) => readBuildings(vectorTile({ building: s }), SIDE);
  it('knows a mapped height, one from floors, and an estimate apart', () => {
    const [a, b, c] = read(square(1000, 1000, 30, 30, { id: 'a', height: 21 }), square(1200, 1000, 30, 30, { id: 'b', num_floors: 4 }), square(1400, 1000, 30, 30, { id: 'c' }));
    expect([a.top, a.source]).toEqual([21, SOURCE.mapped]);
    expect(b.top).toBeCloseTo(12.4);
    expect(b.source).toBe(SOURCE.floors);
    expect(c.source).toBe(SOURCE.estimated);
    expect(c.top).toBeGreaterThan(2);
  });
  it('leaves out what is underground or too small to be a house, and marks the neighbours\' buildings', () => {
    const all = read(square(1000, 1000, 30, 30, { id: 'metro', is_underground: true }), square(1200, 1000, 4, 4, { id: 'hut' }), square(-50, 1000, 20, 20, { id: 'next' }), square(1500, 1000, 30, 30, { id: 'own' }));
    expect(all.map((b) => b.outside)).toEqual([true, false]);
  });
  it('gives a mosque its dome and never treats it as an ordinary house', () => {
    const [m] = read(square(1000, 1000, 50, 50, { id: 'm', '@name': 'Yeni Cami' }));
    expect([m.roof, m.landmark, m.name]).toEqual(['centralDome', true, 'Yeni Cami']);
  });
});
