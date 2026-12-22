/** Is a point on land? From the country outlines the app already ships (Natural Earth 1:110m, so coasts are rough). */
type Ring = [number, number][];
let polys: Promise<Ring[][]> | null = null;

const inRing = (x: number, y: number, r: Ring) => {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
/** Inside one of the polygons and not in one of its holes. */
export const inPolygons = (lon: number, lat: number, ps: Ring[][]) => ps.some((p) => inRing(lon, lat, p[0]) && !p.slice(1).some((h) => inRing(lon, lat, h)));

/** True on land; also true when the outlines cannot be loaded (the close-up is the usual view). */
export async function isOnLand(lon: number, lat: number): Promise<boolean> {
  polys ??= fetch(`${import.meta.env.BASE_URL}data/countries-110m.json`)
    .then((r) => r.json())
    .then((fc: GeoJSON.FeatureCollection) => fc.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates as Ring[]] : f.geometry.type === 'MultiPolygon' ? (f.geometry.coordinates as Ring[][]) : [])));
  try {
    return inPolygons(lon, lat, await polys);
  } catch {
    polys = null;
    return true;
  }
}
