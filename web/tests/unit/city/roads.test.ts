import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { area, segmentRingDistance, type P2 } from '../../../src/map/city/geometry';
import { fitRoads, KERB, ROAD_WIDTH, type Outline, type Road } from '../../../src/map/city/roads';

const box = (x: number, y: number, w: number, h: number, fixed = false): Outline => ({ ring: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], holes: [], fixed });
const road = (cls: string, ...pts: P2[]): Road => ({ cls, bridge: false, pts });
const widths = (f: ReturnType<typeof fitRoads>) => f.lines.map((l) => l.width);

describe('roads and buildings fit together', () => {
  it('an open road keeps its usual width', () => {
    expect(new Set(widths(fitRoads([road('minor', [0, 0], [100, 0])], [])))).toEqual(new Set([5.5]));
  });
  it('a lane narrows to the space between two rows of houses and no house is touched', () => {
    const f = fitRoads([road('minor', [0, 0], [100, 0])], [box(0, 2, 100, 10), box(0, -12, 100, 10)]);
    expect(Math.max(...widths(f))).toBeLessThanOrEqual(2 * (2 - KERB));
    expect(f.report).toMatchObject({ checked: 2, before: 2, cutBack: 0, after: 0 });
  });
  it('a corner standing in the road is cut back', () => {
    const f = fitRoads([road('minor', [0, 0], [100, 0])], [box(40, -0.5, 10, 12)]);
    expect(f.report).toMatchObject({ before: 1, cutBack: 1, removed: 0, after: 0 });
    expect(area(f.outlines[0].ring)).toBeGreaterThan(95);
  });
  it('a lane through the middle of a building becomes a gateway in both walls', () => {
    const f = fitRoads([road('service', [0, 0], [100, 0])], [box(40, -10, 20, 20)]);
    expect(f.report).toMatchObject({ gateways: 1, cutBack: 0, after: 0 });
    expect(f.gates.map((g) => Math.round(g.at[0])).sort()).toEqual([40, 60]);
    expect(area(f.outlines[0].ring)).toBe(400);
  });
  it('a main road through a building splits it', () => {
    const f = fitRoads([road('primary', [0, 0], [100, 0])], [box(40, -20, 20, 40)]);
    expect(f.outlines).toHaveLength(2);
    expect(f.report.after).toBe(0);
  });
  it('a landmark is never cut: the road gives way', () => {
    const mosque = box(0, 1, 100, 30, true);
    const f = fitRoads([road('tertiary', [0, 0], [100, 0])], [mosque]);
    expect(f.outlines[0].ring).toEqual(mosque.ring);
    expect(f.report.after).toBe(0);
  });
  it('bridges are drawn on the ground, so no building stands on one either', () => {
    const f = fitRoads([{ cls: 'primary', bridge: true, pts: [[0, 0], [100, 0]] }], [box(40, -1, 10, 25)]);
    expect(f.report.after).toBe(0);
    expect(Math.min(...f.outlines[0].ring.map((p) => p[1]))).toBeGreaterThanOrEqual(ROAD_WIDTH.primary.least / 2 + KERB);
  });
  it('keeps houses off the railway, and lets the track run through a station', () => {
    const f = fitRoads([road('rail', [0, 0], [100, 0])], [box(10, 0.5, 10, 10), box(50, -15, 30, 30)]);
    expect(f.report.after).toBe(0);
    expect(f.lines.every((l) => l.width >= 3)).toBe(true);
    expect(f.outlines.find((o) => o.source === 1)?.passed).toBe(true);
  });

  // The user's request: check EVERY building. Any town, any roads: no building may end up on asphalt.
  it('leaves no building on any road, in any random town', async () => {
    const coord = fc.integer({ min: -150, max: 150 });
    const roads = fc.array(fc.record({ cls: fc.constantFrom(...Object.keys(ROAD_WIDTH)), pts: fc.array(fc.tuple(coord, coord), { minLength: 2, maxLength: 5 }) }), { minLength: 1, maxLength: 6 });
    const houses = fc.array(fc.record({ x: coord, y: coord, w: fc.integer({ min: 4, max: 45 }), h: fc.integer({ min: 4, max: 45 }), turn: fc.integer({ min: 0, max: 89 }), fixed: fc.boolean() }), { minLength: 1, maxLength: 25 });
    await fc.assert(fc.property(roads, houses, (rs, hs) => {
      const outlines = hs.map(({ x, y, w, h, turn, fixed }): Outline => {
        const c = Math.cos((turn * Math.PI) / 180), s = Math.sin((turn * Math.PI) / 180);
        return { ring: box(0, 0, w, h).ring.map(([a, b]): P2 => [x + a * c - b * s, y + a * s + b * c]), holes: [], fixed };
      });
      const f = fitRoads(rs.map((r) => ({ ...r, bridge: false })), outlines);
      expect(f.report.after).toBe(0);
      // checked again from the outside, against what is really drawn: every building that has no archway
      f.outlines.forEach((o) => {
        if (o.passed) return;
        for (const l of f.lines) {
          if (l.cls === 'path') continue;
          for (let k = 1; k < l.pts.length; k++) {
            const d = segmentRingDistance(l.pts[k - 1], l.pts[k], o.ring);
            expect(d).toBeGreaterThanOrEqual(l.width / 2 - 0.02);
          }
        }
      });
    }), { numRuns: Number(process.env.CITY_RUNS ?? 300) });
  });
});
