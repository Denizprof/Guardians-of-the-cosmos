import { describe, expect, it } from 'vitest';
import { CELLS, ITEM_BYTES, MeshWriter, packItems, packTrees, TREE_BYTES, VERTEX_BYTES, XY_UNIT, Z_UNIT, type Item, type Skin } from '../../../src/map/city/buffers';

const skin: Skin = { kind: 7, rgb: [200, 100, 300], id: 16999, source: 2, seed: 63, length: 12, height: 9 };
const item = (x: number, y: number): Item => ({ at: [x, y, 5], angle: 1, size: [1, 2, 3], rgb: [1, 2, 3], kind: 2, id: 16999 });

describe('packed buildings', () => {
  it('keeps positions within half a unit, and the id of the last of 17,000 buildings', () => {
    const w = new MeshWriter();
    w.vertex([-923.456, 611.11, 87.77], [0, 0, 1], 1, 2, skin);
    const { vertices } = w.done(), d = new DataView(vertices);
    expect(vertices.byteLength).toBe(VERTEX_BYTES);
    expect(Math.abs(d.getInt16(0, true) * XY_UNIT + 923.456)).toBeLessThanOrEqual(XY_UNIT / 2 + 1e-9);
    expect(Math.abs(d.getInt16(4, true) * Z_UNIT - 87.77)).toBeLessThanOrEqual(Z_UNIT / 2 + 1e-9);
    expect(d.getUint16(6, true)).toBe(16999);
    expect([d.getUint8(11), d.getUint8(20), d.getUint8(22)]).toEqual([7, 200, 255]);
    expect([d.getUint8(23) >> 2, d.getUint8(23) & 3]).toEqual([63, 2]); // look and height source share a byte
  });
  it('grows without losing anything', () => {
    const w = new MeshWriter(), n = 5000;
    for (let i = 0; i < n; i++) w.quad([[i % 900, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, i % 100]], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], skin);
    const { vertices, indices } = w.done(), d = new DataView(vertices);
    expect(vertices.byteLength).toBe(n * 4 * VERTEX_BYTES);
    expect(indices.length).toBe(n * 6);
    expect(Array.from(indices.slice(-6))).toEqual([0, 1, 2, 0, 2, 3].map((k) => (n - 1) * 4 + k));
    for (const i of [0, 255, 256, n - 1]) expect(d.getInt16(i * 4 * VERTEX_BYTES, true)).toBe(Math.round((i % 900) / XY_UNIT));
    expect([w.low, w.high]).toEqual([0, 99]);
  });
});

describe('packed small objects', () => {
  it('groups them by place, so that each cell can be drawn alone', () => {
    const side = 800, list = [item(399, 399), item(-399, -399), item(-350, -390), item(5000, 0)], { data, cells } = packItems(list, side);
    expect(data.byteLength).toBe(4 * ITEM_BYTES);
    expect(cells.length).toBe(CELLS * CELLS + 1);
    expect([cells[0], cells[1], cells[CELLS * CELLS]]).toEqual([0, 2, 4]);
    expect(new DataView(data).getInt16(3 * ITEM_BYTES, true) * XY_UNIT).toBeCloseTo(399);
    expect(new DataView(data).getUint16(14, true)).toBe(16999);
  });
  it('keeps the size of a tree, and copes with none', () => {
    const { data } = packTrees([{ at: [1, 2, 3], height: 9.2, radius: 3.35, rgb: [10, 20, 30], seed: 1 }], 800), d = new DataView(data);
    expect(data.byteLength).toBe(TREE_BYTES);
    expect([d.getUint8(6) / 10, d.getUint8(7) / 20, d.getUint8(11)]).toEqual([9.2, 3.35, 255]);
    expect(packTrees([], 800).data.byteLength).toBe(0);
  });
});
