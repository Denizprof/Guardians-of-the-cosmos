import { describe, expect, it } from 'vitest';
import { onGlobe } from '../../src/map/MapTools';

describe('map tools: is the mouse over the globe?', () => {
  const at = (x: number, y: number) => ({ point: { x, y }, lngLat: { lng: 0, lat: 0 } }) as unknown as Parameters<typeof onGlobe>[1];
  const map = (terrain: unknown) => ({ project: () => ({ x: 100, y: 100 }), getTerrain: () => terrain }) as unknown as Parameters<typeof onGlobe>[0];
  it('is true where the coordinate lies under the mouse and false in the space round the globe', () => {
    expect(onGlobe(map(null), at(101, 100))).toBe(true);
    expect(onGlobe(map(null), at(300, 100))).toBe(false);
  });
  it('is always true close up, where terrain fills the view', () => {
    expect(onGlobe(map({}), at(300, 100))).toBe(true);
  });
});
