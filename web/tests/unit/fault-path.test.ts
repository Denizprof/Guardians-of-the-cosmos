import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { faultPath, type LonLat } from '../../src/map/faultPath';

const len = (p: LonLat[]) => p.slice(1).reduce((s, q, i) => s + Math.hypot((q[0] - p[i][0]) * 111.32 * Math.cos((q[1] * Math.PI) / 180), (q[1] - p[i][1]) * 111.32), 0);

describe('the line of an earthquake follows the real fault', () => {
  // two pieces of one east-west fault, the second stored backwards, and a fault far away
  const lines: LonLat[][] = [[[30, 40], [31, 40]], [[32, 40], [31.01, 40]], [[50, 10], [51, 10]]];

  it('runs through the point of the fault next to the epicentre, half the length each way', () => {
    const p = faultPath(lines, 40.05, 30.5, 60)!;
    expect([...p.west, ...p.east].every(([, lat]) => Math.abs(lat - 40) < 1e-6)).toBe(true);
    expect(len(p.west)).toBeCloseTo(30, 0);
    expect(len(p.east)).toBeCloseTo(30, 0);
  });
  it('goes on into the next piece of the same fault', () => {
    const p = faultPath(lines, 40, 30.9, 100)!;
    expect(Math.max(...p.east.map((q) => q[0]))).toBeGreaterThan(31.3);
  });
  it('stops where the fault ends', () => {
    const p = faultPath(lines, 40, 30.1, 100)!;
    expect(Math.min(...p.west.map((q) => q[0]))).toBeCloseTo(30, 6);
  });
  it('is nothing when no fault is near', () => expect(faultPath(lines, 45, 30, 100)).toBeNull());
  it('finds the East Anatolian fault under the 2023 Maraş earthquake', () => {
    const real = (JSON.parse(fs.readFileSync('public/data/faults.json', 'utf8')).features as { geometry: { coordinates: LonLat[][] } }[]).flatMap((f) => f.geometry.coordinates);
    const p = faultPath(real, 37.23, 37.01, 300)!;
    expect(p).not.toBeNull();
    expect(len(p.west) + len(p.east)).toBeGreaterThan(200);
  });
});
