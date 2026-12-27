/**
 * The travelling spotlight: a canvas over the app that dims everything except the control to use, frames that
 * control with four amber corners, and glides from one control to the next. The globe stays easy to see: only the
 * panels and bars over it step back clearly. It also draws the rings of an echo when a step is done. It redraws only
 * while something moves, and then only where it moves.
 */
import { DUR, easeInOut, easeOut, reducedMotion } from './motion';
import type { Rect } from '../components/tutorialPlacement';

const TRAVEL = DUR.sweep;
const ECHO = DUR.scene;
const PAD = 9;
const RADIUS = 12;
/** How dark the globe gets, and how dark the panels over it. */
const GLOBE = 0.22;
const PANELS = 0.5;

interface Echo { x: number; y: number; at: number; big: boolean }
export interface Aim {
  /** The control to frame (read again on every frame, so the light follows a panel that slides in). */
  target: Element | null;
  /** A larger region to leave lit, such as the open list the control is in. */
  light?: Element | null;
  /** Dim the rest of the app. */
  dim: boolean;
  /** Where the app's panels and bars are. */
  ui?: Rect[];
}

const rectOf = (el: Element): Rect | null => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
};
const mix = (a: Rect, b: Rect, t: number): Rect => ({
  left: a.left + (b.left - a.left) * t,
  top: a.top + (b.top - a.top) * t,
  right: a.right + (b.right - a.right) * t,
  bottom: a.bottom + (b.bottom - a.bottom) * t,
});
const grow = (r: Rect, p: number): Rect => ({ left: r.left - p, top: r.top - p, right: r.right + p, bottom: r.bottom + p });
const differs = (a: Rect | null, b: Rect | null) => (!a || !b ? a !== b : Math.abs(a.left - b.left) + Math.abs(a.top - b.top) + Math.abs(a.right - b.right) + Math.abs(a.bottom - b.bottom) > 0.5);

export class Spotlight {
  private ctx: CanvasRenderingContext2D | null = null;
  private raf = 0;
  private aim_: Aim = { target: null, dim: false };
  private from: Rect | null = null;
  private lightFrom: Rect | null = null;
  private shown: Rect | null = null;
  private lit: Rect | null = null;
  private startedAt = -1e9;
  private pulseAt = -1e9;
  private dimNow = 0;
  private frameNow = 0;
  private last = 0;
  private echoes: Echo[] = [];
  /** what the last frame drew, to clear only that */
  private drawn: { dim: number; ui: string; box: Rect | null } = { dim: -1, ui: '', box: null };
  private colors = { sar: '#e9c46a', ok: '#63d297', dim: '6, 9, 14' };

  constructor(private canvas: HTMLCanvasElement) {
    try {
      this.ctx = typeof CanvasRenderingContext2D === 'undefined' ? null : canvas.getContext('2d');
    } catch {
      this.ctx = null; // no canvas: the marked control still has its CSS outline
    }
    const css = getComputedStyle(document.documentElement);
    this.colors.sar = css.getPropertyValue('--sar').trim() || this.colors.sar;
    this.colors.ok = css.getPropertyValue('--ok').trim() || this.colors.ok;
    this.resize();
  }

  resize = () => {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(window.innerWidth * ratio);
    const h = Math.round(window.innerHeight * ratio);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.drawn.dim = -1; // a new size starts empty
    this.wake();
  };

  /** Point at a control (or at nothing). A new control starts the light travelling from where it is. */
  aim(a: Aim) {
    const moved = a.target !== this.aim_.target;
    const changed = moved || a.dim !== this.aim_.dim || (a.light ?? null) !== (this.aim_.light ?? null) || JSON.stringify(a.ui ?? []) !== JSON.stringify(this.aim_.ui ?? []);
    this.aim_ = a;
    if (moved) {
      this.from = this.shown;
      this.lightFrom = this.lit;
      this.startedAt = performance.now();
      this.pulseAt = this.startedAt + (this.from ? TRAVEL * 0.8 : 0);
    }
    const on = a.dim && !!a.target;
    this.canvas.dataset.on = String(on);
    this.canvas.dataset.target = a.target?.getAttribute('data-tut') ?? '';
    // the poll calls this a few times a second: wake only for a change, or when the control has moved by itself
    if (changed || (a.target && differs(rectOf(a.target), this.shown))) this.wake();
  }

  /** Draw attention to the control again (the visitor has waited a while). */
  pulse() {
    this.pulseAt = performance.now();
    this.wake();
  }

  /** Rings that open from a point: the step is done. */
  echo(x: number, y: number, big = false) {
    if (reducedMotion()) return;
    this.echoes.push({ x, y, at: performance.now(), big });
    this.wake();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private wake() {
    if (!this.ctx) return;
    if (reducedMotion()) {
      this.dimNow = this.aim_.dim ? 1 : 0;
      this.frameNow = this.aim_.target ? 1 : 0;
      this.startedAt = -1e9;
      this.pulseAt = -1e9;
    }
    if (!this.raf) {
      this.last = 0;
      this.raf = requestAnimationFrame(this.draw);
    }
  }

  private draw = (now: number) => {
    this.raf = 0;
    const c = this.ctx;
    if (!c) return;
    const dt = this.last ? Math.min(64, now - this.last) : 16;
    this.last = now;
    const { target, light, dim } = this.aim_;
    const live = target ? rectOf(target) : null;
    const liveLight = light ? rectOf(light) : null;
    const t = easeInOut((now - this.startedAt) / TRAVEL);
    const goal = live && grow(live, PAD);
    const goalLight = liveLight ? grow(liveLight, PAD) : goal;
    const before = this.shown;
    // no control yet: the light opens on the first one instead of flying in from a corner
    this.shown = goal ? (this.from && t < 1 ? mix(this.from, goal, t) : goal) : this.shown;
    this.lit = goalLight ? (this.lightFrom && t < 1 ? mix(this.lightFrom, goalLight, t) : goalLight) : this.lit;

    const step = (v: number, to: number) => (Math.abs(to - v) < 0.01 ? to : v + (to - v) * (1 - Math.exp(-dt / 90)));
    this.dimNow = reducedMotion() ? (dim && goal ? 1 : 0) : step(this.dimNow, dim && goal ? 1 : 0);
    this.frameNow = reducedMotion() ? (goal ? 1 : 0) : step(this.frameNow, goal ? 1 : 0);

    const w = window.innerWidth;
    const h = window.innerHeight;
    // while only the light travels, the darkness around it stays as it is: redraw just the part that changes
    const ui = this.aim_.ui ?? [];
    const key = JSON.stringify(ui);
    const part = [this.shown, this.lit, this.from && t < 1 ? this.from : null].filter((x): x is Rect => !!x).reduce<Rect | null>((m, x) => (m ? { left: Math.min(m.left, x.left), top: Math.min(m.top, x.top), right: Math.max(m.right, x.right), bottom: Math.max(m.bottom, x.bottom) } : x), null);
    const box = part && grow(part, 34);
    const all = this.dimNow !== this.drawn.dim || key !== this.drawn.ui || this.echoes.length > 0 || !box || !this.drawn.box;
    const old = this.drawn.box;
    this.drawn = { dim: this.echoes.length ? -1 : this.dimNow, ui: key, box };
    c.save();
    if (!all) {
      const area = { left: Math.min(old!.left, box.left), top: Math.min(old!.top, box.top), right: Math.max(old!.right, box.right), bottom: Math.max(old!.bottom, box.bottom) };
      c.beginPath();
      c.rect(area.left, area.top, area.right - area.left, area.bottom - area.top);
      c.clip();
    }
    c.clearRect(0, 0, w, h);
    if (this.dimNow > 0.004) {
      c.fillStyle = `rgba(${this.colors.dim}, ${GLOBE * this.dimNow})`;
      c.fillRect(0, 0, w, h);
      c.fillStyle = `rgba(${this.colors.dim}, ${PANELS * this.dimNow})`;
      for (const r of ui) {
        this.box(c, r, 10);
        c.fill();
      }
      if (this.lit) {
        c.globalCompositeOperation = 'destination-out';
        // a soft edge: wide faint strokes first, then the clear centre
        for (const [width, alpha] of [[34, 0.12], [22, 0.2], [12, 0.34]] as const) {
          c.strokeStyle = `rgba(0, 0, 0, ${alpha})`;
          c.lineWidth = width;
          this.box(c, this.lit, RADIUS);
          c.stroke();
        }
        c.fillStyle = '#000';
        this.box(c, this.lit, RADIUS);
        c.fill();
        c.globalCompositeOperation = 'source-over';
      }
    }
    let busy = this.dimNow > 0.004 !== (dim && !!goal) || Math.abs(this.dimNow - (dim && goal ? 1 : 0)) > 0.01 || Math.abs(this.frameNow - (goal ? 1 : 0)) > 0.01;

    if (this.shown && this.frameNow > 0.01) {
      // the trail: a thin line from the last control, drawn while the light travels
      if (this.from && t < 1 && goal) {
        const a = this.from;
        const x0 = (a.left + a.right) / 2;
        const y0 = (a.top + a.bottom) / 2;
        const x1 = (this.shown.left + this.shown.right) / 2;
        const y1 = (this.shown.top + this.shown.bottom) / 2;
        const g = c.createLinearGradient(x0, y0, x1, y1 + 0.01);
        g.addColorStop(0, 'rgba(233, 196, 106, 0)');
        g.addColorStop(1, this.colors.sar);
        c.globalAlpha = Math.sin(Math.PI * t) * 0.7;
        c.strokeStyle = g;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x0, y0);
        c.lineTo(x1, y1);
        c.stroke();
        c.globalAlpha = 1;
      }
      const p = (now - this.pulseAt) / DUR.sweep;
      const pulsing = p > 0 && p < 2;
      // the corners close in on the control, twice, then hold still
      const gap = pulsing ? 9 * (1 - easeOut(p % 1)) : 0;
      this.corners(c, grow(this.shown, gap), this.frameNow);
      if (pulsing || t < 1) busy = true;
      if (this.pulseAt > now) busy = true;
    }

    this.echoes = this.echoes.filter((e) => now - e.at < ECHO + 400);
    for (const e of this.echoes) {
      busy = true;
      for (let i = 0; i < 3; i++) {
        const v = (now - e.at - i * 160) / ECHO;
        if (v <= 0 || v >= 1) continue;
        c.globalAlpha = (1 - v) * 0.8;
        c.strokeStyle = this.colors.ok;
        c.lineWidth = 2.5 * (1 - v) + 0.5;
        c.beginPath();
        c.arc(e.x, e.y, 6 + easeOut(v) * (e.big ? Math.max(w, h) * 0.42 : 110), 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha = 1;
      }
    }
    c.restore();
    if (differs(before, this.shown)) busy = true;
    if (busy) this.raf = requestAnimationFrame(this.draw);
    else if (!goal) {
      this.shown = null; // faded out: the next control starts fresh
      this.lit = null;
    }
  };

  private box(c: CanvasRenderingContext2D, r: Rect, radius: number) {
    c.beginPath();
    c.roundRect(r.left, r.top, Math.max(0, r.right - r.left), Math.max(0, r.bottom - r.top), radius);
  }

  private corners(c: CanvasRenderingContext2D, r: Rect, alpha: number) {
    r = { left: Math.max(4, r.left), top: Math.max(4, r.top), right: Math.min(window.innerWidth - 4, r.right), bottom: Math.min(window.innerHeight - 4, r.bottom) };
    const w = r.right - r.left;
    const h = r.bottom - r.top;
    const arm = Math.min(16, w / 3, h / 2.4);
    c.globalAlpha = alpha;
    c.strokeStyle = this.colors.sar;
    c.lineWidth = 2.5;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    const k = Math.min(RADIUS, arm);
    for (const [x, y, sx, sy] of [[r.left, r.top, 1, 1], [r.right, r.top, -1, 1], [r.right, r.bottom, -1, -1], [r.left, r.bottom, 1, -1]] as const) {
      c.moveTo(x + sx * (k + arm * 0.4), y);
      c.lineTo(x + sx * k, y);
      c.quadraticCurveTo(x, y, x, y + sy * k);
      c.lineTo(x, y + sy * (k + arm * 0.25));
    }
    c.stroke();
    c.globalAlpha = 1;
  }
}
