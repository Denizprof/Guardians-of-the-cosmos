// "These go into each other": nothing that is drawn may cut through anything else.
import { describe, expect, it } from 'vitest';
import type { Item } from '../../../src/map/city/buffers';
import type { Building } from '../../../src/map/city/footprints';
import { area, type P2 } from '../../../src/map/city/geometry';
import type { Placed } from '../../../src/map/city/mesh';
import type { Fit } from '../../../src/map/city/roads';
import { overlapArea, separate } from '../../../src/map/city/separate';
import { Space } from '../../../src/map/city/space';
import { between } from '../../../src/map/city/groundTiles';

const box = (x: number, y: number, w: number, h: number): P2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const house = (ring: P2[], top = 9, more: Partial<Building> = {}): Building => ({ ring, holes: [], base: 0, top, roofHeight: 0, roof: 'auto', source: 2, name: '', cls: '', landmark: false, cut: false, outside: false, look: 0, ...more });
const placed = (ring: P2[], top = 9): Placed => ({ id: 0, ring, building: house(ring, top), seed: 0, ground: 0, eave: top, top, floors: 3, shape: 'flat', ridge: null, walls: [], colour: [0, 0, 0], plain: false });
const fit = (width: number, ...pts: P2[]): Fit => ({ lines: [{ cls: 'minor', bridge: false, oneway: false, width, pts }], outlines: [], gates: [], report: { checked: 0, before: 0, cutBack: 0, removed: 0, gateways: 0, after: 0 } });
const none = fit(1, [500, 500], [510, 500]);
const thing = (x: number, y: number, z = 3, size: [number, number, number] = [2, 1, 1]): Item => ({ at: [x, y, z], angle: 0, size, rgb: [0, 0, 0], kind: 0, id: 0 });

describe('buildings do not stand in each other', () => {
  it('cuts the smaller one back to the wall of the larger', () => {
    const [a, b] = separate([house(box(0, 0, 20, 20)), house(box(18, 5, 10, 10))]);
    expect(area(a.ring)).toBe(400);
    expect(area(b.ring)).toBeCloseTo(80, 0);
    expect(overlapArea(a.ring, b.ring)).toBeLessThan(0.05);
  });
  it('drops a copy, keeps a tower on its podium, and never cuts a landmark', () => {
    expect(separate([house(box(0, 0, 20, 20)), house(box(2, 2, 15, 15))])).toHaveLength(1);
    expect(separate([house(box(0, 0, 40, 40)), house(box(5, 5, 15, 15), 60)])).toHaveLength(2);
    const mosque = house(box(0, 0, 10, 10), 12, { landmark: true });
    expect(separate([house(box(8, 0, 30, 10)), mosque])[1].ring).toEqual(mosque.ring);
  });
  it('a house in the courtyard of another stays', () => {
    expect(separate([house(box(0, 0, 40, 40), 12, { holes: [[[10, 10], [10, 30], [30, 30], [30, 10]]] }), house(box(15, 15, 8, 8), 6)])).toHaveLength(2);
  });
});

describe('small objects and trees keep to free space', () => {
  const own = placed(box(0, 0, 10, 10)), next = placed(box(12, 0, 10, 10));
  it('refuses a balcony that reaches the next house or another balcony', () => {
    const s = new Space([own, next], none);
    expect(s.claim([thing(11.2, 5)], own, false)).toBe(false);
    expect(s.claim([thing(5, -0.5)], own, false)).toBe(true);
    expect(s.claim([thing(6, -0.5)], own, false)).toBe(false);
    expect(s.claim([thing(6, -0.5, 6)], own, false)).toBe(true); // one floor up
  });
  it('keeps rooftop objects on their own roof', () => {
    const s = new Space([own], none);
    expect(s.claim([thing(9.8, 5, 9)], own, true)).toBe(false);
    expect(s.claim([thing(5, 5, 9)], own, true)).toBe(true);
  });
  it('gives a tree only the room that is free', () => {
    const s = new Space([own], fit(6, [0, 20], [100, 20]));
    expect(s.room([5, 5], 3, 9)).toBe(0); // in the house
    expect(s.room([50, 21], 3, 9)).toBe(0); // on the street
    expect(s.room([5, 13.5], 5, 9)).toBeCloseTo(3.38, 1); // between house and street
    s.plant([50, 5], 3);
    expect(s.room([54, 5], 3, 9)).toBeLessThan(1);
  });
  it('a balcony in the way makes the tree smaller', () => {
    const s = new Space([own], none);
    s.claim([thing(5, -0.5)], own, false);
    expect(s.room([5, -3], 5, 9)).toBeLessThan(2);
  });
});

describe('ground height', () => {
  // a pixel describes the middle of its cell; reading it at the corner sank houses into hillsides
  it('is a pixel\'s own value in the middle of that pixel, and the mean between two', () => {
    const slope = (i: number) => i * 10;
    expect(between(slope, 5.5, 3.5)).toBe(50);
    expect(between(slope, 6, 3.5)).toBe(55);
    expect(between(slope, 0, 3.5)).toBe(-5); // needs the neighbour's pixel
  });
});
