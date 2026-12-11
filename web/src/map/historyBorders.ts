/** Snapshots of the world map in Historical Basemaps (aourednik, GPL-3.0). Borders are approximate. */
export const BORDER_SNAPSHOTS = [1900, 1914, 1920, 1930, 1938, 1945, 1960, 1994];

/** The snapshot that shows the world as it was in `year` (the latest one not after it). */
export function historyBordersYear(year: number): number {
  let pick = BORDER_SNAPSHOTS[0];
  for (const s of BORDER_SNAPSHOTS) if (s <= year) pick = s;
  return pick;
}

export const historyBordersUrl = (snap: number) =>
  `https://cdn.jsdelivr.net/gh/aourednik/historical-basemaps@master/geojson/world_${snap}.geojson`;
