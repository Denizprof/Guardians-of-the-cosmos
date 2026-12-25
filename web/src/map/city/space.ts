// Keeps count of the space that is taken, so that nothing drawn on a building or street goes into anything else.
import type { Item } from './buffers';
import { Grid, pointInRing, pointSegment, ringBox, type P2 } from './geometry';
import type { Placed } from './mesh';
import { isTrack, type Fit } from './roads';
import { insideConvex } from './separate';

/** Air kept between two objects, in metres. */
const GAP = 0.12;
/** Trains are wider than their track. */
const TRAIN = 1;
/** Nothing is planted this close to a house of the next tile: its balconies are not known here. */
const BALCONY = 1.5;
/** Near the tile's border, a road may continue a little wider in the next tile. */
const SEAM = 12;
const WIDER = 1.2;
const touches = (a: readonly P2[], b: readonly P2[]): boolean => insideConvex(a, b).length > 0;

export function itemRing(i: Pick<Item, 'at' | 'angle' | 'size'>, grow = 0): P2[] {
  const c = Math.cos(i.angle), s = Math.sin(i.angle), w = i.size[0] / 2 + grow, d = i.size[1] / 2 + grow;
  return ([[-w, -d], [w, -d], [w, d], [-w, d]] as P2[]).map(([x, y]): P2 => [i.at[0] + c * x - s * y, i.at[1] + s * x + c * y]);
}
const ringDistance = (p: P2, r: readonly P2[]): number => (pointInRing(p, r) ? 0 : r.reduce((m, a, k) => Math.min(m, pointSegment(p, a, r[(k + 1) % r.length])), Infinity));

export class Space {
  private readonly houses = new Grid(30);
  private readonly items = new Grid(20);
  private readonly taken: { ring: P2[]; low: number; high: number }[] = [];
  private readonly trees = new Grid(20);
  private readonly crowns: { at: P2; radius: number }[] = [];
  private readonly roads = new Grid(40);
  private readonly segs: { a: P2; b: P2; half: number }[] = [];

  constructor(private readonly placed: readonly Placed[], fit: Fit, private readonly border = Infinity) {
    placed.forEach((p, i) => this.houses.add(i, ringBox(p.ring)));
    for (const l of fit.lines) for (let k = 1; k < l.pts.length; k++) this.roads.add(this.segs.push({ a: l.pts[k - 1], b: l.pts[k], half: l.width / 2 + (isTrack(l.cls) ? TRAIN : 0) }) - 1, ringBox([l.pts[k - 1], l.pts[k]]));
  }

  /** Takes the space for one object made of `parts`, or answers false when something is already there. */
  claim(parts: readonly Item[], own: Placed, onRoof: boolean): boolean {
    const wide = parts.map((i) => ({ ring: itemRing(i, GAP), low: i.at[2], high: i.at[2] + i.size[2] }));
    for (const [k, w] of wide.entries()) {
      const box = ringBox(w.ring), ring = itemRing(parts[k]);
      if (onRoof && !ring.every((p) => pointInRing(p, own.ring))) return false;
      if (!onRoof && touches(own.ring, itemRing({ ...parts[k], size: [parts[k].size[0] - 0.02, parts[k].size[1] - 0.04, 1] }))) return false;
      if (this.houses.near(box).some((i) => { const h = this.placed[i]; return h !== own && h.top > w.low && h.ground + h.building.base < w.high && touches(h.ring, w.ring); })) return false;
      if (this.items.near(box).some((i) => { const t = this.taken[i]; return t.low < w.high && t.high > w.low && touches(t.ring, w.ring); })) return false;
    }
    for (const w of wide) this.items.add(this.taken.push(w) - 1, ringBox(w.ring));
    return true;
  }

  /** The widest crown (up to `most`) that fits at a point without reaching a house, street, balcony or other tree. */
  room(p: P2, most: number, top: number): number {
    const box: [number, number, number, number] = [p[0], p[1], p[0], p[1]];
    let free = most;
    const wider = Math.max(Math.abs(p[0]), Math.abs(p[1])) > this.border - SEAM ? WIDER : 0;
    for (const i of this.roads.near(box, most + 11)) { free = Math.min(free, pointSegment(p, this.segs[i].a, this.segs[i].b) - this.segs[i].half - wider); if (free <= 0) return 0; }
    for (const i of this.houses.near(box, most + BALCONY)) { free = Math.min(free, ringDistance(p, this.placed[i].ring) - (this.placed[i].building.outside ? BALCONY : 0)); if (free <= 0) return 0; }
    for (const i of this.items.near(box, most)) if (this.taken[i].low < top) free = Math.min(free, ringDistance(p, this.taken[i].ring));
    for (const i of this.trees.near(box, most + 6)) free = Math.min(free, Math.hypot(this.crowns[i].at[0] - p[0], this.crowns[i].at[1] - p[1]) - this.crowns[i].radius);
    return free - GAP;
  }
  plant(at: P2, radius: number): void { this.trees.add(this.crowns.push({ at, radius }) - 1, [at[0], at[1], at[0], at[1]]); }
}
