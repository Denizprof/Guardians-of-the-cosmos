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
  /** Show this area (west, south, east, north) as large as the free part of the window allows, instead of `zoom`. */
  fit?: [number, number, number, number];
  /** Move the globe to the right by this share of the window, away from an open list (not on phones). */
  shift?: number;
  /** Move the globe up by this share of the window, to clear a wide card at the bottom. */
  lift?: number;
  /** Nothing covers the globe now: drop what is left of the room kept for a panel or the front page. */
  clear?: true;
}

/** Fly to a view. The globe is on phones too: there the camera stays a little farther out. */
export function flyTo(map: MlMap | null, v: View): void {
  if (!map) return;
  const phone = window.innerWidth <= 820;
  if (v.fit && phone) {
    // the map still keeps the room of the open sheet, which is down now: only the bars and the card count
    // (`lift` is half of what the card covers)
    const [w, s, e, n] = v.fit;
    const y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);
    const top = 148;
    const bottom = window.innerHeight * (1 - 2 * (v.lift ?? 0)) - 36;
    const zoom = Math.log2(Math.min((window.innerWidth - 20) / ((e - w) / 360), Math.max(120, bottom - top) / (y(n) - y(s))) / 512);
    // an offset, not a new margin: the map with the after image follows the centre of this one, not its margins
    const p = map.getPadding();
    const offset: [number, number] = [0, Math.round((top + bottom - window.innerHeight - (p.top ?? 0) + (p.bottom ?? 0)) / 2)];
    stopSpin(map);
    map.flyTo({ center: [(w + e) / 2, (s + n) / 2], zoom, pitch: 0, bearing: 0, offset, duration: reducedMotion() ? 0 : (v.time ?? 2200), curve: 1.3, easing: easeInOut });
    return;
  }
  const best = v.fit && map.cameraForBounds?.([[v.fit[0], v.fit[1]], [v.fit[2], v.fit[3]]], { padding: { top: 96, bottom: 136, left: 24, right: 24 } });
  const to = { center: best?.center ?? v.center, zoom: best?.zoom ?? v.zoom - (phone ? 0.7 : 0), pitch: v.pitch ?? 0, bearing: v.bearing ?? 0 };
  const offset: [number, number] = best ? [0, 0] : [phone ? 0 : Math.round(window.innerWidth * (v.shift ?? 0)), -Math.round(window.innerHeight * (v.lift ?? 0))];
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
