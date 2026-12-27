// Heights for buildings nobody has measured: copied from nearby buildings of similar size, else a typical value.
// Tested on 3,900 known heights in 19 Turkish towns: mean error 3 to 6 m in most, about 10 m where little is mapped.
import { area, Grid, type P2 } from './geometry';

export interface Known { at: P2; area: number; height: number }

const SIZE = [70, 130, 220, 400, 900, Infinity];
const DENSITY = [0.08, 0.16, 0.26, 0.38, Infinity];
/** Median height by footprint (rows) and by built-up share of the surroundings (columns). First column: villages. */
const TYPICAL = [
  [3.1, 6.2, 6.2, 9.3, 9.3],
  [3.1, 6.2, 9.3, 9.3, 12.4],
  [6.2, 9.3, 15.5, 15.5, 12.4],
  [6.2, 15.5, 18.6, 15.5, 15.5],
  [6.2, 18.6, 18.6, 18.6, 18.6],
  [6.2, 9.3, 18.6, 18.6, 15.5],
];
const REACH = 250;
const CELL = 100;
const TALLEST_NEIGHBOUR = 45;

export function typicalHeight(footprint: number, density: number): number {
  return TYPICAL[SIZE.findIndex((s) => footprint < s)][DENSITY.findIndex((d) => density < d)];
}

export function heightEstimator(all: readonly { at: P2; area: number }[], known: readonly Known[]): (at: P2, footprint: number) => number {
  const built = new Map<string, number>();
  const cell = (p: P2) => [Math.floor(p[0] / CELL), Math.floor(p[1] / CELL)];
  for (const b of all) { const [i, j] = cell(b.at); built.set(`${i},${j}`, (built.get(`${i},${j}`) ?? 0) + b.area); }
  const usable = known.filter((k) => k.height > 2.5 && k.height < TALLEST_NEIGHBOUR);
  const grid = new Grid(REACH);
  usable.forEach((k, i) => grid.add(i, [k.at[0], k.at[1], k.at[0], k.at[1]]));
  return (at, footprint) => {
    const near = grid.near([at[0], at[1], at[0], at[1]], REACH)
      .map((i): [number, number, number] => { const k = usable[i], d = Math.hypot(k.at[0] - at[0], k.at[1] - at[1]); return [d + 60 * Math.abs(Math.log(k.area / footprint)), k.height, d]; })
      .filter((n) => n[2] <= REACH).sort((a, b) => a[0] - b[0]).slice(0, 5).map((n) => n[1]).sort((a, b) => a - b);
    if (near.length >= 3) return near[near.length >> 1];
    const [i, j] = cell(at);
    let sum = 0;
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) sum += built.get(`${i + u},${j + v}`) ?? 0;
    return typicalHeight(footprint, sum / (3 * CELL) ** 2);
  };
}

export const knownFrom = (at: P2, ring: readonly P2[], height: number): Known => ({ at, area: area(ring), height });
