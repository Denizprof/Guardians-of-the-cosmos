// Compact GPU buffers. A dense Turkish town centre has 16,000 buildings in one tile, so every byte counts.
import type { P2 } from './geometry';
import type { Rgb } from './groundTiles';

export type P3 = [number, number, number];
/** Units of the packed positions: 4 cm sideways, 5 cm up. */
export const XY_UNIT = 0.04;
export const Z_UNIT = 0.05;
export const UV_UNIT = 0.02;
export const VERTEX_BYTES = 24;
export const ITEM_BYTES = 20;
export const TREE_BYTES = 12;
/** Small objects are grouped in cells, so that only those near the viewer are drawn. */
export const CELLS = 8;

const i16 = (v: number) => Math.max(-32768, Math.min(32767, Math.round(v)));
const u8 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

class Bytes {
  view: DataView;
  length = 0;
  constructor(private readonly stride: number) { this.view = new DataView(new ArrayBuffer(stride * 1024)); }
  /** Byte offset of a new record. */
  next(): number {
    const at = this.length * this.stride;
    if (at + this.stride > this.view.byteLength) {
      const bigger = new Uint8Array(this.view.byteLength * 2);
      bigger.set(new Uint8Array(this.view.buffer));
      this.view = new DataView(bigger.buffer);
    }
    this.length++;
    return at;
  }
  done(): ArrayBuffer { return this.view.buffer.slice(0, this.length * this.stride) as ArrayBuffer; }
}

/** What stays the same over one surface. */
export interface Skin { kind: number; rgb: Rgb; id: number; source: number; seed: number; length: number; height: number }

export class MeshWriter {
  private readonly v = new Bytes(VERTEX_BYTES);
  private index = new Uint32Array(6144);
  private used = 0;
  low = Infinity;
  high = -Infinity;

  vertex(p: P3, n: P3, u: number, v: number, s: Skin): number {
    const o = this.v.next(), d = this.v.view;
    this.low = Math.min(this.low, p[2]); this.high = Math.max(this.high, p[2]);
    d.setInt16(o, i16(p[0] / XY_UNIT), true); d.setInt16(o + 2, i16(p[1] / XY_UNIT), true); d.setInt16(o + 4, i16(p[2] / Z_UNIT), true);
    d.setUint16(o + 6, s.id, true);
    d.setInt8(o + 8, Math.round(n[0] * 127)); d.setInt8(o + 9, Math.round(n[1] * 127)); d.setInt8(o + 10, Math.round(n[2] * 127)); d.setUint8(o + 11, s.kind);
    d.setInt16(o + 12, i16(u / UV_UNIT), true); d.setInt16(o + 14, i16(v / UV_UNIT), true); d.setInt16(o + 16, i16(s.length / UV_UNIT), true); d.setInt16(o + 18, i16(s.height / UV_UNIT), true);
    d.setUint8(o + 20, u8(s.rgb[0])); d.setUint8(o + 21, u8(s.rgb[1])); d.setUint8(o + 22, u8(s.rgb[2])); d.setUint8(o + 23, s.seed * 4 + s.source);
    return this.v.length - 1;
  }
  triangle(a: number, b: number, c: number): void {
    if (this.used + 3 > this.index.length) { const bigger = new Uint32Array(this.index.length * 2); bigger.set(this.index); this.index = bigger; }
    this.index[this.used++] = a; this.index[this.used++] = b; this.index[this.used++] = c;
  }
  quad(p: [P3, P3, P3, P3], n: P3, uv: [P2, P2, P2, P2], s: Skin): void {
    const k = p.map((q, i) => this.vertex(q, n, uv[i][0], uv[i][1], s));
    this.triangle(k[0], k[1], k[2]); this.triangle(k[0], k[2], k[3]);
  }
  done(): { vertices: ArrayBuffer; indices: Uint32Array } { return { vertices: this.v.done(), indices: this.index.slice(0, this.used) }; }
}

export interface Item { at: P3; angle: number; size: P3; rgb: Rgb; kind: number; id: number }
export interface Tree { at: P3; height: number; radius: number; rgb: Rgb; seed: number }
export interface Packed { data: ArrayBuffer; cells: Uint32Array }

function byCell<T extends { at: P3 }>(list: readonly T[], side: number): { sorted: T[]; cells: Uint32Array } {
  const index = (v: number) => Math.max(0, Math.min(CELLS - 1, Math.floor((v / side + 0.5) * CELLS)));
  const groups: T[][] = Array.from({ length: CELLS * CELLS }, () => []);
  for (const i of list) groups[index(i.at[1]) * CELLS + index(i.at[0])].push(i);
  const cells = new Uint32Array(CELLS * CELLS + 1);
  groups.forEach((g, k) => { cells[k + 1] = cells[k] + g.length; });
  return { sorted: groups.flat(), cells };
}

export function packItems(list: readonly Item[], side: number): Packed {
  const { sorted, cells } = byCell(list, side), d = new DataView(new ArrayBuffer(sorted.length * ITEM_BYTES));
  sorted.forEach((it, k) => {
    const o = k * ITEM_BYTES;
    [it.at[0] / XY_UNIT, it.at[1] / XY_UNIT, it.at[2] / Z_UNIT, (it.angle / Math.PI) * 32767, it.size[0] * 100, it.size[1] * 100, it.size[2] * 100].forEach((v, j) => d.setInt16(o + j * 2, i16(v), true));
    d.setUint16(o + 14, it.id, true);
    it.rgb.forEach((c, j) => d.setUint8(o + 16 + j, u8(c)));
    d.setUint8(o + 19, it.kind);
  });
  return { data: d.buffer as ArrayBuffer, cells };
}

export function packTrees(list: readonly Tree[], side: number): Packed {
  const { sorted, cells } = byCell(list, side), d = new DataView(new ArrayBuffer(sorted.length * TREE_BYTES));
  sorted.forEach((t, k) => {
    const o = k * TREE_BYTES;
    d.setInt16(o, i16(t.at[0] / XY_UNIT), true); d.setInt16(o + 2, i16(t.at[1] / XY_UNIT), true); d.setInt16(o + 4, i16(t.at[2] / Z_UNIT), true);
    d.setUint8(o + 6, u8(t.height * 10)); d.setUint8(o + 7, u8(t.radius * 20));
    t.rgb.forEach((c, j) => d.setUint8(o + 8 + j, u8(c)));
    d.setUint8(o + 11, u8(t.seed * 255));
  });
  return { data: d.buffer as ArrayBuffer, cells };
}
