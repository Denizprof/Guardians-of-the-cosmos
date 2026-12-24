/** Camera moves of the tutorials on the live globe: they show what the text says and never take the wheel for long. */
import type { Map as MlMap } from 'maplibre-gl';
import { stopSpin } from '../map/placeData';
import { easeInOut, reducedMotion } from './motion';

export interface View {
  center: [number, number];
  zoom: number;
  pitch?: number;
  bearing?: number;
  /** ms */
  time?: number;
  /** Move the globe up by this share of the window, to clear a wide card at the bottom. */
  lift?: number;
  /** Nothing covers the globe now: drop what is left of the room kept for a panel or the front page. */
  clear?: true;
}

/** Fly to a view. The globe is on phones too: there the camera stays a little farther out. */
export function flyTo(map: MlMap | null, v: View): void {
  if (!map) return;
  const zoom = v.zoom - (window.innerWidth <= 820 ? 0.7 : 0);
  const to = { center: v.center, zoom, pitch: v.pitch ?? 0, bearing: v.bearing ?? 0 };
  const offset: [number, number] = [0, -Math.round(window.innerHeight * (v.lift ?? 0))];
  stopSpin(map);
  map.flyTo({ ...to, offset, ...(v.clear ? { padding: { left: 0, top: 0, right: 0, bottom: 0 } } : {}), duration: reducedMotion() ? 0 : (v.time ?? 2200), curve: 1.3, easing: easeInOut });
}

/** Turn the globe by some degrees, in step with the pointer that shows the gesture. */
export function turn(map: MlMap | null, degrees: number, ms: number): void {
  if (!map || reducedMotion()) return;
  const c = map.getCenter();
  stopSpin(map).easeTo({ center: [c.lng + degrees, c.lat], duration: ms, easing: easeInOut });
}

/** Where a place is on the screen, or null while it is behind the globe or outside the window. */
export function onScreen(map: MlMap | null, at: [number, number]): { x: number; y: number } | null {
  if (!map) return null;
  const p = map.project(at);
  if (!map.getTerrain()) {
    // the far side of the globe also projects to a point: going back from the screen must lead to the same place
    const back = map.unproject(p);
    const dLon = Math.abs(((back.lng - at[0] + 540) % 360) - 180);
    if (dLon > 1.5 || Math.abs(back.lat - at[1]) > 1.5) return null;
  }
  const r = map.getContainer().getBoundingClientRect();
  if (p.x < 0 || p.y < 0 || p.x > r.width || p.y > r.height) return null;
  return { x: r.left + p.x, y: r.top + p.y };
}
