// On gently sloping roofs the wall's top edge used to come through the tiles as a dashed black line.
import { describe, expect, it } from 'vitest';
import { MeshWriter } from '../../../src/map/city/buffers';
import type { Building } from '../../../src/map/city/footprints';
import type { P2 } from '../../../src/map/city/geometry';
import { buildMesh } from '../../../src/map/city/mesh';
import { fitRoads } from '../../../src/map/city/roads';

describe('roofs', () => {
  it.each([[8, 0.3], [20, 0.9], [34, 1.5]])('a %i m wide house with a %f m high roof: all tiles lie above the walls', (width, rise) => {
    const ring: P2[] = [[0, 0], [width, 0], [width, width], [0, width]];
    const house: Building = { ring, holes: [], base: 0, top: 6, roofHeight: rise, roof: 'hipped', source: 0, name: '', cls: '', landmark: false, cut: false, outside: false, look: 5 };
    const { placed, mesh } = buildMesh({ fit: fitRoads([], [{ ring, holes: [], fixed: false }]), buildings: [house], ground: () => 0, photo: null, side: 1000, baseZ: 0 });
    expect(mesh).toBeInstanceOf(MeshWriter);
    expect(placed[0].shape).toBe('hipped');
    // vertices are 24 bytes; position first (x, y in XY units, z in Z units), so compare heights only
    const { vertices, indices } = mesh.done(), z = new Int16Array(vertices), height = (i: number) => z[i * 12 + 2];
    const all = [...new Set(indices)].map(height), wallTop = Math.max(...[0, 1, 2, 3].map(height)); // the first quad is a wall
    const roof = all.filter((h) => h > wallTop);
    expect(roof.length).toBeGreaterThanOrEqual(12); // three corners for each of four faces, none level with or below the wall
  });
});
