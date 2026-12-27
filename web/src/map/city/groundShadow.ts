// Shadows and the soft dark edge where buildings meet the ground, painted once per tile and draped over the hills.
import { SUN } from './constants';
import type { P2 } from './geometry';
import type { Placed } from './mesh';
import type { Tree } from './buffers';

const SIZE = 2048;
/** The picture is larger than the tile, so shadows that fall across its border are not cut off. */
export const SHADOW_MARGIN = 50;

export async function paintGroundShadow(placed: readonly Placed[], trees: readonly Tree[], side: number): Promise<Blob> {
  const width = side + 2 * SHADOW_MARGIN, k = SIZE / width;
  // Painted by the processor (`willReadFrequently`): on the graphics card thousands of small shapes from two workers held up
  // the map so long that Edge restarted its graphics process and the globe went blank.
  const canvas = () => { const g = new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true }); if (!g) throw new Error('No 2D canvas'); return g; };
  const X = (x: number) => (x + width / 2) * k, Y = (y: number) => (width / 2 - y) * k;
  const dx = -SUN[0] / SUN[2], dy = -SUN[1] / SUN[2];
  const trace = (g: OffscreenCanvasRenderingContext2D, r: readonly P2[]) => { g.beginPath(); r.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.closePath(); };

  const cast = canvas();
  cast.fillStyle = '#000';
  for (const p of placed) {
    const lo = p.building.base, hi = p.building.top - (p.top - p.eave) * 0.6, at = (q: P2, h: number): P2 => [q[0] + dx * h, q[1] + dy * h];
    p.ring.forEach((a, i) => { const b = p.ring[(i + 1) % p.ring.length]; trace(cast, [at(a, lo), at(b, lo), at(b, hi), at(a, hi)]); cast.fill(); });
    trace(cast, p.ring.map((q) => at(q, hi))); cast.fill();
  }
  for (const t of trees) {
    const h = t.height * 0.6;
    cast.beginPath();
    cast.ellipse(X(t.at[0] + dx * h), Y(t.at[1] + dy * h), t.radius * k * 1.25, t.radius * k, Math.atan2(-dy, dx), 0, 7);
    cast.fill();
  }
  // blurred once as a whole, not once per building
  const edge = canvas();
  edge.strokeStyle = 'rgba(12,16,30,0.42)'; edge.lineWidth = 3.2 * k; edge.lineJoin = 'round';
  for (const p of placed) if (!p.building.base) { trace(edge, p.ring); edge.stroke(); }
  const g = canvas();
  g.filter = 'blur(3px)';
  g.drawImage(edge.canvas, 0, 0);
  g.filter = 'blur(0.8px)';
  const tint = canvas();
  tint.drawImage(cast.canvas, 0, 0);
  tint.globalCompositeOperation = 'source-in'; tint.fillStyle = 'rgb(12,18,38)'; tint.fillRect(0, 0, SIZE, SIZE);
  g.globalAlpha = 0.58;
  g.drawImage(tint.canvas, 0, 0);
  return g.canvas.convertToBlob({ type: 'image/png' });
}
