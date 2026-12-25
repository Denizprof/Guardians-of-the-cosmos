// MapLibre layer that draws every loaded tile: buildings, then trees and small objects near the camera.
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl';
import { cameraOf, inView, tileMatrix, type Vec3 } from './camera';
import type { CityTile } from './buildTile';
import { SUN, tileAt, tileMetres } from './constants';
import { boxMesh, compile, GlTile, treeMesh } from './glTile';
import { BUILDING_FS, BUILDING_VS, ITEM_FS, ITEM_VS, PASS, TREE_FS, TREE_VS } from './shaders';

export const CITY_LAYER = 'city-3d';
export interface Picked { tile: CityTile; id: number }

const SHADOW_SIZE = 4096;
/** Half the width of the square with sun shadows, and how far the view may move before it is drawn again (metres). */
const SHADOW_REACH = 1400;
const SHADOW_DRIFT = 260;
const ITEM_REACH = 800;
const TREE_REACH = 1500;
const UNIFORMS = ['uM', 'uPass', 'uShift', 'uReach', 'uSun', 'uFog', 'uH', 'uShadows', 'uCam', 'uSel', 'uTile'] as const;
type Uniforms = Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
interface Program { program: WebGLProgram; u: Uniforms }
interface Drawn { t: GlTile; m: Float64Array; camera: Vec3; index: number }

export class CityLayer implements CustomLayerInterface {
  readonly id = CITY_LAYER;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  selected: Picked | null = null;
  private map: MlMap | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private programs: { building: Program; item: Program; tree: Program } | null = null;
  private shapes: { box: WebGLBuffer; tree: WebGLBuffer } | null = null;
  private heights: { texture: WebGLTexture; frame: WebGLFramebuffer; depth: WebGLRenderbuffer } | null = null;
  /** centre of the shadow map: tile coordinates and base height; null = must be drawn again */
  private shadowAt: { x: number; y: number; z: number; side: number } | null = null;
  private readonly tiles = new Map<string, GlTile>();
  /** kept so that the layer can be rebuilt after the browser drops the graphics context */
  private readonly data = new Map<string, CityTile>();
  private pick: { x: number; y: number; done: (p: Picked | null) => void } | null = null;

  constructor(private readonly onError: (message: string) => void) {}

  onAdd(map: MlMap, gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    this.map = map;
    if (!('drawElementsInstanced' in gl)) return this.onError('WebGL2 is not available');
    this.gl = gl;
    try {
      const make = (vs: string, fs: string): Program => { const program = compile(gl, vs, fs); return { program, u: Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)])) as Uniforms }; };
      this.programs = { building: make(BUILDING_VS, BUILDING_FS), item: make(ITEM_VS, ITEM_FS), tree: make(TREE_VS, TREE_FS) };
      const buffer = (d: Float32Array<ArrayBuffer>) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; };
      this.shapes = { box: buffer(boxMesh() as Float32Array<ArrayBuffer>), tree: buffer(treeMesh() as Float32Array<ArrayBuffer>) };
      this.heights = this.makeHeightMap(gl);
      for (const [key, tile] of this.data) this.tiles.set(key, new GlTile(gl, tile, this.shapes.box, this.shapes.tree));
    } catch (e) {
      this.programs = null;
      this.onError(e instanceof Error ? e.message : String(e));
    }
  }

  onRemove(_map: MlMap, gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    this.tiles.forEach((t) => t.free());
    this.tiles.clear();
    if (this.programs) for (const p of Object.values(this.programs)) gl.deleteProgram(p.program);
    if (this.shapes) { gl.deleteBuffer(this.shapes.box); gl.deleteBuffer(this.shapes.tree); }
    if (this.heights) { gl.deleteTexture(this.heights.texture); gl.deleteFramebuffer(this.heights.frame); gl.deleteRenderbuffer(this.heights.depth); }
    this.programs = this.shapes = this.heights = this.shadowAt = this.gl = null;
    this.pick?.done(null);
    this.pick = null;
  }

  add(key: string, tile: CityTile): void {
    this.data.set(key, tile);
    if (this.gl && this.shapes) this.tiles.set(key, new GlTile(this.gl, tile, this.shapes.box, this.shapes.tree));
    this.shadowAt = null;
    this.map?.triggerRepaint();
  }
  drop(key: string): void {
    if (this.selected && this.selected.tile === this.data.get(key)) this.selected = null;
    this.data.delete(key);
    this.tiles.get(key)?.free();
    this.tiles.delete(key);
    this.shadowAt = null;
    this.map?.triggerRepaint();
  }
  select(p: Picked | null): void { this.selected = p; this.map?.triggerRepaint(); }

  /** The building under a point of the map (CSS pixels), or null. */
  pickAt(x: number, y: number): Promise<Picked | null> {
    this.pick?.done(null);
    if (!this.tiles.size || !this.map) return Promise.resolve(null);
    const map = this.map;
    return new Promise((done) => { this.pick = { x, y, done }; map.triggerRepaint(); });
  }

  private makeHeightMap(gl: WebGL2RenderingContext) {
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null; // still drawn, only without cast shadows
    const size = Math.min(SHADOW_SIZE, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number), before = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const texture = gl.createTexture(), frame = gl.createFramebuffer(), depth = gl.createRenderbuffer();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16F, size, size);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, size, size);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, before);
    if (ok) return { texture, frame, depth };
    gl.deleteTexture(texture); gl.deleteFramebuffer(frame); gl.deleteRenderbuffer(depth);
    return null;
  }

  private state(gl: WebGL2RenderingContext): void {
    // the depth range stays as MapLibre set it, or the terrain would hide everything
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true);
  }

  /** From a tile's metres to the shadow map's metres. */
  private shift(t: CityTile): Vec3 {
    const s = this.shadowAt;
    return s ? [(t.x + 0.5 - s.x) * s.side, (s.y - t.y - 0.5) * s.side, t.baseZ - s.z] : [0, 0, 0];
  }

  private drawHeights(gl: WebGL2RenderingContext, p: Program): void {
    const c = this.map!.getCenter(), [x, y] = tileAt(c.lng, c.lat), side = tileMetres(Math.floor(y)), s = this.shadowAt;
    if (!this.heights || (s && Math.hypot(x - s.x, y - s.y) * side < SHADOW_DRIFT)) return;
    const first = [...this.tiles.values()].sort((a, b) => Math.hypot(a.tile.x + 0.5 - x, a.tile.y + 0.5 - y) - Math.hypot(b.tile.x + 0.5 - x, b.tile.y + 0.5 - y))[0];
    this.shadowAt = { x, y, side, z: first.tile.baseZ };
    const before = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, vp = gl.getParameter(gl.VIEWPORT) as Int32Array, size = Math.min(SHADOW_SIZE, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.heights.frame);
    gl.viewport(0, 0, size, size);
    this.state(gl);
    gl.clearColor(-10000, 0, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(p.program);
    gl.uniform1i(p.u.uPass, PASS.heights); gl.uniform1f(p.u.uReach, SHADOW_REACH); gl.uniform1i(p.u.uH, 1);
    for (const t of this.tiles.values()) { gl.uniform3f(p.u.uShift, ...this.shift(t.tile)); t.drawBuildings(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, before);
    gl.viewport(vp[0], vp[1], vp[2], vp[3]);
  }

  private use(gl: WebGL2RenderingContext, p: Program, { t, m, camera }: Drawn): void {
    gl.useProgram(p.program);
    gl.uniformMatrix4fv(p.u.uM, false, new Float32Array(m));
    gl.uniform3f(p.u.uShift, ...this.shift(t.tile)); gl.uniform1f(p.u.uReach, SHADOW_REACH); gl.uniform3f(p.u.uSun, ...SUN);
    gl.uniform1f(p.u.uFog, 1 / 1.5 / this.map!.getCanvas().clientHeight); gl.uniform1i(p.u.uH, 1); gl.uniform1f(p.u.uShadows, this.heights ? 1 : 0);
    gl.uniform3f(p.u.uCam, ...camera);
  }

  private drawBuildings(gl: WebGL2RenderingContext, p: Program, list: readonly Drawn[], pass: number): void {
    for (const d of list) {
      this.use(gl, p, d);
      gl.uniform1i(p.u.uPass, pass);
      gl.uniform1f(p.u.uSel, this.selected?.tile === d.t.tile ? this.selected.id : -1);
      gl.uniform1f(p.u.uTile, d.index + 1);
      d.t.drawBuildings();
    }
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput): void {
    const gl = this.gl, p = this.programs;
    if (!gl || !p || !this.tiles.size) { this.pick?.done(null); this.pick = null; return; }
    const main = args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>;
    const list = [...this.tiles.values()].map((t, index): Drawn => { const m = tileMatrix(main, t.tile.x, t.tile.y, t.tile.side, t.tile.baseZ); return { t, m, camera: cameraOf(m), index }; })
      .filter(({ t, m }) => inView(m, t.tile.side / 2 + 40, t.tile.low, t.tile.high))
      .sort((a, b) => Math.hypot(a.camera[0], a.camera[1]) - Math.hypot(b.camera[0], b.camera[1])); // near first: hidden pixels are cheap
    this.drawHeights(gl, p.building);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.heights?.texture ?? null);
    if (this.pick) this.runPick(gl, p.building, list);
    this.state(gl);
    this.drawBuildings(gl, p.building, list, PASS.colour);
    for (const d of list) { this.use(gl, p.item, d); d.t.drawItems(d.camera, ITEM_REACH); }
    for (const d of list) { this.use(gl, p.tree, d); d.t.drawTrees(d.camera, TREE_REACH); }
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
  }

  private runPick(gl: WebGL2RenderingContext, p: Program, list: readonly Drawn[]): void {
    const { x, y, done } = this.pick!;
    this.pick = null;
    const before = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, vp = gl.getParameter(gl.VIEWPORT) as Int32Array, [w, h] = [vp[2], vp[3]], ratio = w / this.map!.getCanvas().clientWidth;
    const frame = gl.createFramebuffer(), colour = gl.createRenderbuffer(), depth = gl.createRenderbuffer(), px = new Uint8Array(4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    for (const [b, format, slot] of [[colour, gl.RGBA8, gl.COLOR_ATTACHMENT0], [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, b);
      gl.renderbufferStorage(gl.RENDERBUFFER, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, b);
    }
    this.state(gl);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.drawBuildings(gl, p, list, PASS.pick);
    gl.readPixels(Math.round(x * ratio), h - 1 - Math.round(y * ratio), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, before);
    gl.viewport(vp[0], vp[1], vp[2], vp[3]);
    gl.deleteFramebuffer(frame); gl.deleteRenderbuffer(colour); gl.deleteRenderbuffer(depth);
    const hit = list.find((d) => d.index + 1 === px[2]);
    done(hit ? { tile: hit.t.tile, id: px[0] + px[1] * 256 } : null);
  }
}
