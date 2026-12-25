// One tile's buffers on the graphics card.
import { CELLS, ITEM_BYTES, TREE_BYTES, VERTEX_BYTES, type Packed } from './buffers';
import type { CityTile } from './buildTile';

type GL = WebGL2RenderingContext;

export function compile(gl: GL, vs: string, fs: string): WebGLProgram {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type);
    if (!s) throw new Error('3D city: no shader (graphics context lost)');
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`3D city shader: ${gl.getShaderInfoLog(s) ?? 'unknown error'}`);
    gl.attachShader(p, s);
    gl.deleteShader(s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`3D city program: ${gl.getProgramInfoLog(p) ?? 'unknown error'}`);
  return p;
}

/** A unit box (x, y from -0.5 to 0.5, z from 0 to 1) with normals. */
export function boxMesh(): Float32Array {
  const out: number[] = [];
  for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, at = (a: number, b: number) => { const p = [0, 0, 0]; p[axis] = s / 2; p[u] = a; p[v] = b; p[2] += 0.5; const n = [0, 0, 0]; n[axis] = s; return [...p, ...n]; };
    const q = [at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5)];
    for (const k of [0, 1, 2, 0, 2, 3]) out.push(...q[k]);
  }
  return new Float32Array(out);
}
const TREE_ROWS = 8;
const TREE_COLS = 12;
/** A tree: a coarse ball (w = 0) and a five-sided trunk (w = 1). */
export function treeMesh(): Float32Array {
  const out: number[] = [], rows = TREE_ROWS, cols = TREE_COLS;
  const ball = (i: number, j: number) => { const t = (i / rows) * Math.PI, p = (j / cols) * 2 * Math.PI; return [Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t), 0]; };
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) out.push(...ball(i + a, j + b));
  const post = (j: number, z: number) => [Math.cos((j / 5) * 2 * Math.PI), Math.sin((j / 5) * 2 * Math.PI), z, 1];
  for (let j = 0; j < 5; j++) for (const [a, z] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) out.push(...post(j + a, z));
  return new Float32Array(out);
}

interface Instances { vao: WebGLVertexArrayObject; buffer: WebGLBuffer; cells: Uint32Array; corners: number }

export class GlTile {
  readonly count: number;
  private readonly vao: WebGLVertexArrayObject;
  private readonly buffers: WebGLBuffer[] = [];
  private readonly items: Instances;
  private readonly trees: Instances;

  constructor(private readonly gl: GL, readonly tile: CityTile, box: WebGLBuffer, tree: WebGLBuffer) {
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.upload(gl.ARRAY_BUFFER, tile.vertices);
    const { SHORT, UNSIGNED_SHORT, BYTE, UNSIGNED_BYTE } = gl;
    ([[3, SHORT, false, 0], [1, UNSIGNED_SHORT, false, 6], [3, BYTE, true, 8], [1, UNSIGNED_BYTE, false, 11], [2, SHORT, false, 12], [2, SHORT, false, 16], [4, UNSIGNED_BYTE, true, 20]] as const).forEach(([n, type, norm, at], k) => {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, n, type, norm, VERTEX_BYTES, at);
    });
    this.upload(gl.ELEMENT_ARRAY_BUFFER, tile.indices);
    this.count = tile.indices.length;
    this.items = this.instances(tile.items, box, [3, 3], 36);
    this.trees = this.instances(tile.trees, tree, [4], TREE_ROWS * TREE_COLS * 6 + 30);
    gl.bindVertexArray(null);
  }

  private upload(target: number, data: AllowSharedBufferSource): WebGLBuffer {
    const b = this.gl.createBuffer();
    this.gl.bindBuffer(target, b);
    this.gl.bufferData(target, data, this.gl.STATIC_DRAW);
    this.buffers.push(b);
    return b;
  }

  private instances(p: Packed, mesh: WebGLBuffer, sizes: number[], corners: number): Instances {
    const gl = this.gl, vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
    const stride = sizes.reduce((a, b) => a + b, 0) * 4;
    sizes.forEach((n, k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, gl.FLOAT, false, stride, k * 12); });
    return { vao, buffer: this.upload(gl.ARRAY_BUFFER, p.data), cells: p.cells, corners };
  }

  drawBuildings(): void {
    if (!this.count) return;
    this.gl.bindVertexArray(this.vao);
    this.gl.drawElements(this.gl.TRIANGLES, this.count, this.gl.UNSIGNED_INT, 0);
  }

  /** Draws the objects in the cells nearer than `reach` metres to the camera (tile coordinates). */
  private drawNear(s: Instances, stride: number, point: (from: number) => void, first: number, attributes: number, camera: readonly number[], reach: number): void {
    const gl = this.gl, size = this.tile.side / CELLS;
    if (!s.cells[CELLS * CELLS]) return;
    gl.bindVertexArray(s.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, s.buffer);
    for (let k = 0; k < attributes; k++) { gl.enableVertexAttribArray(first + k); gl.vertexAttribDivisor(first + k, 1); }
    const near = (c: number) => {
      const x = ((c % CELLS) + 0.5 - CELLS / 2) * size, y = (Math.floor(c / CELLS) + 0.5 - CELLS / 2) * size;
      return Math.hypot(Math.max(0, Math.abs(camera[0] - x) - size / 2), Math.max(0, Math.abs(camera[1] - y) - size / 2), camera[2]) < reach;
    };
    // WebGL2 cannot start at a later instance, so each run of near cells gets its own pointers
    for (let c = 0; c < CELLS * CELLS; c++) {
      if (!near(c)) continue;
      const from = s.cells[c];
      while (c + 1 < CELLS * CELLS && near(c + 1)) c++;
      const n = s.cells[c + 1] - from;
      if (!n) continue;
      point(from * stride);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, s.corners, n);
    }
  }

  drawItems(camera: readonly number[], reach: number): void {
    const gl = this.gl;
    this.drawNear(this.items, ITEM_BYTES, (o) => {
      gl.vertexAttribPointer(2, 4, gl.SHORT, false, ITEM_BYTES, o);
      gl.vertexAttribPointer(3, 3, gl.SHORT, false, ITEM_BYTES, o + 8);
      gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, ITEM_BYTES, o + 16);
    }, 2, 3, camera, reach);
  }
  drawTrees(camera: readonly number[], reach: number): void {
    const gl = this.gl;
    this.drawNear(this.trees, TREE_BYTES, (o) => {
      gl.vertexAttribPointer(1, 3, gl.SHORT, false, TREE_BYTES, o);
      gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, false, TREE_BYTES, o + 6);
      gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, TREE_BYTES, o + 8);
    }, 1, 3, camera, reach);
  }

  free(): void {
    for (const v of [this.vao, this.items.vao, this.trees.vao]) this.gl.deleteVertexArray(v);
    for (const b of this.buffers) this.gl.deleteBuffer(b);
  }
}
