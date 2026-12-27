/** Where the tutorial card goes on a desktop: next to the control to press, clear of everything that is open. */
export interface Rect { left: number; top: number; right: number; bottom: number }
/** `side`: which side of the control the card is on (its pointer faces the control); 'none' has no pointer. */
export interface Placement { left: number; top: number; side: 'below' | 'right' | 'left' | 'above' | 'none'; /** pointer position along that edge, px */ arrow: number }

export interface PlaceInput {
  view: { width: number; height: number };
  card: { width: number; height: number };
  target: Rect | null;
  /** The drawer or panel the control sits in: the card goes beside it, not on top of its other controls. */
  edge: Rect | null;
  /** Space to leave free under the control (a list will open there), px. */
  keepBelow: number;
  obstacles: Rect[];
  /** The visitor works on the globe itself: use a bottom corner, so the globe stays in view. */
  aside?: boolean;
  /** Where the card is now: it stays there while it covers nothing and the control has not changed. */
  keep?: Placement | null;
}

const GAP = 16;
const MARGIN = 12;
/** Bottom centre, above the year bar. */
const DOCK_BOTTOM = 136;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

export function placeCard({ view, card, target, edge, keepBelow, obstacles, aside, keep }: PlaceInput): Placement {
  const { width: w, height: h } = card;
  const maxLeft = view.width - w - MARGIN;
  const maxTop = view.height - h - MARGIN;
  const options: Placement[] = [];
  const blocked = [...obstacles];
  if (target) {
    const cx = (target.left + target.right) / 2;
    const cy = (target.top + target.bottom) / 2;
    const beside = edge ?? target;
    if (keepBelow) blocked.push({ left: target.left, right: target.right, top: target.bottom, bottom: target.bottom + keepBelow });
    const alongX = clamp(cx - w / 2, MARGIN, maxLeft);
    const alongY = clamp(cy - h / 2, MARGIN, maxTop);
    const arrowX = clamp(cx - alongX, 20, w - 20);
    const arrowY = clamp(cy - alongY, 20, h - 20);
    const below: Placement = { left: alongX, top: target.bottom + GAP, side: 'below', arrow: arrowX };
    const right: Placement = { left: beside.right + GAP, top: alongY, side: 'right', arrow: arrowY };
    const left: Placement = { left: beside.left - GAP - w, top: alongY, side: 'left', arrow: arrowY };
    const above: Placement = { left: alongX, top: target.top - GAP - h, side: 'above', arrow: arrowX };
    options.push(...(edge ? [right, left, below, above] : [below, right, left, above]));
    // diagonal: beside the space kept free under the control
    options.push({ left: target.right + GAP, top: target.bottom + GAP, side: 'none', arrow: 0 }, { left: target.left - GAP - w, top: target.bottom + GAP, side: 'none', arrow: 0 });
  }
  const free = obstacles.filter((o) => o.bottom - o.top > view.height * 0.5);
  const from = Math.max(0, ...free.filter((o) => o.left < view.width / 3).map((o) => o.right));
  const to = Math.min(view.width, ...free.filter((o) => o.right > (view.width * 2) / 3).map((o) => o.left));
  // the docks: bottom centre of what the open panels leave free, then the corners
  const dock = (left: number, lift = 0): Placement => ({ left, top: clamp(view.height - DOCK_BOTTOM - lift - h, MARGIN, maxTop), side: 'none', arrow: 0 });
  const centre = dock(clamp((from + to - w) / 2, MARGIN, maxLeft));
  const corners = [dock(Math.max(MARGIN, to - w - 2 * MARGIN)), dock(from + 2 * MARGIN), dock(maxLeft), dock(MARGIN)];
  options.push(...(aside ? [...corners.map((c) => ({ ...c, top: clamp((view.height - h) / 2, MARGIN, maxTop) })), ...corners, centre] : [centre, ...corners]));
  if (keep) options.unshift({ ...keep, side: 'none', arrow: 0 });
  let best = options[options.length - 1];
  let least = Infinity;
  for (const o of options) {
    if (o.left < MARGIN || o.top < MARGIN || o.left > maxLeft + 0.5 || o.top > maxTop + 0.5) continue;
    const box = { left: o.left, top: o.top, right: o.left + w, bottom: o.top + h };
    const covered = blocked.reduce((sum, b) => sum + overlap(box, b), 0) + (target ? overlap(box, target) : 0);
    if (covered < least) { least = covered; best = o; }
    if (covered === 0) break;
  }
  return { ...best, left: Math.round(best.left), top: Math.round(best.top), arrow: Math.round(best.arrow) };
}
