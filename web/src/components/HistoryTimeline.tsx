import { useState, type CSSProperties } from 'react';
import { IconClose } from './icons';
import type { TileOverlay } from '../map/overlays';
import { MODIS_FIRST, OLD_PROTOCOL, PHOTO_FIRST, SHARP_FIRST, lookOf, photoYears } from '../map/oldEarth';

/** The slider starts where our event catalogs start; which picture each year has is decided in map/oldEarth.ts. */
export const HISTORY_FIRST = 1900;
export const HISTORY_LAST = 2025;

/** The real satellite picture of a year, or null for a year without one (the globe is an old-style map then). */
export function historyOverlay(year: number): TileOverlay | null {
  const look = lookOf(year);
  if (look === 'map' || look === 'now') return null;
  const base = { id: 'history-truecolor', tileSize: 256, minzoom: 0, opacity: 1 };
  if (look === 'landsat') {
    const [a, b] = photoYears(year)!;
    return { ...base, url: `${OLD_PROTOCOL}://landsat/${year}/{z}/{y}/{x}`, maxzoom: 12, paint: { 'raster-saturation': 0.05 }, attribution: `Landsat ${a}-${b}: NASA WELD via NASA GIBS (USGS/NASA Landsat)` };
  }
  if (look === 'modis') {
    return { ...base, url: `${OLD_PROTOCOL}://modis/${year}/{z}/{y}/{x}`, maxzoom: 8, paint: { 'raster-brightness-min': 0.03 }, attribution: `MODIS Terra ${year} via NASA GIBS` };
  }
  return {
    ...base,
    url: `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-${year}_3857/default/g/{z}/{y}/{x}.jpg`,
    maxzoom: 14,
    // some yearly mosaics come out with a blue cast: pull the colour back toward the neutral look of the base map
    paint: { 'raster-saturation': -0.28, 'raster-contrast': 0.1, 'raster-brightness-max': 0.9, 'raster-hue-rotate': -8 },
    attribution: `Sentinel-2 cloudless ${year} by EOX IT Services GmbH (contains modified Copernicus Sentinel data ${year})`,
  };
}

const GIBS_RTC =
  'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OPERA_L2_Radiometric_Terrain_Corrected_SAR_Sentinel-1/default';

/**
 * Radar view: the last 10 days of Sentinel-1 radar passes (OPERA RTC-S1 via NASA GIBS), oldest first so the newest
 * day draws on top. Daily swaths do not cover the whole Earth, so the optical map shows through the gaps.
 */
export const FIRE_PIXEL_FIRST = 2003;
export const FIRE_PIXEL_LAST = 2025;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Real fire detections of one month: NASA MODIS thermal anomalies (via GIBS), one picture every 3 days of that month,
 * drawn together so the fire pixels of the month appear on the map.
 */
export function fireOverlays(year: number, month: number): TileOverlay[] {
  const out: TileOverlay[] = [];
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  for (let d = 1; d <= last; d += 3) {
    const day = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    out.push({
      id: `fire-pix-${d}`,
      url: `https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=MODIS_Combined_Thermal_Anomalies_All&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true&TIME=${day}`,
      tileSize: 256,
      minzoom: 0,
      maxzoom: 9,
      opacity: 1,
      attribution: 'MODIS fire detections (NASA FIRMS) via NASA GIBS',
    });
  }
  return out;
}

export function radarOverlays(now = new Date()): TileOverlay[] {
  const out: TileOverlay[] = [];
  for (let back = 10; back >= 1; back--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - back));
    const day = d.toISOString().slice(0, 10);
    out.push({
      id: `radar-view-${back}`,
      url: `${GIBS_RTC}/${day}/GoogleMapsCompatible_Level12/{z}/{y}/{x}.png`,
      tileSize: 256,
      minzoom: 0,
      maxzoom: 12,
      opacity: 1,
      // grey like a radar picture: the colour channels of the product look like noise on a globe
      paint: { 'raster-saturation': -1, 'raster-contrast': 0.25, 'raster-brightness-min': 0.05 },
      attribution: 'OPERA RTC-S1 (Copernicus Sentinel-1) via NASA GIBS',
    });
  }
  return out;
}

interface Props {
  /** The year shown, or null for today's map. */
  year: number | null;
  onYear: (y: number | null) => void;
  radar: boolean;
  onRadar: (on: boolean) => void;
  onClose: () => void;
  /** Why this activity has no records for some years. */
  gapNote?: { before: number; text: string };
  /** Wildfire activity: month chooser for the real satellite fire pixels of that year. */
  fireMonth?: number;
  /** Last year of the slider: the latest year that has data for the chosen activity. */
  maxYear?: number;
  /** First year of the slider: the earliest year that has data for the chosen activity. */
  minYear?: number;
  onFireMonth?: (m: number) => void;
  /** The year on the right of the divider while two years are compared, or null. */
  compare?: number | null;
  onCompare?: (y: number | null) => void;
}

/** What the globe shows in a year, in words: shown beside the year and read out with the slider. */
export function yearPicture(year: number): string {
  const look = lookOf(year);
  if (look === 'map') return 'Old-style map: we have no satellite picture of the whole Earth for this year. Borders and events are from this time';
  if (look === 'landsat') {
    const [a, b] = photoYears(year)!;
    return year >= a && year <= b ? `Real satellite photos, taken ${a}–${b} (Landsat). Dark grey: no photo` : `The nearest real satellite photos, taken ${a}–${b} (Landsat). Dark grey: no photo`;
  }
  return look === 'modis' ? 'Real satellite photos of this summer (NASA MODIS). Sharp to about 500 m' : 'Real satellite photos of this year (Sentinel-2). Sharp to 10 m';
}

/** The stretches of the track, each with its own kind of picture. */
const ERAS = [
  { look: 'map', from: HISTORY_FIRST, to: PHOTO_FIRST },
  { look: 'landsat', from: PHOTO_FIRST, to: MODIS_FIRST },
  { look: 'modis', from: MODIS_FIRST, to: SHARP_FIRST },
  { look: 'sharp', from: SHARP_FIRST, to: HISTORY_LAST },
] as const;
const TICKS = [1900, 1920, 1940, 1960, PHOTO_FIRST, MODIS_FIRST, SHARP_FIRST];

/** "Earth through the years": every year shows the real picture nearest to it, or an old-style map. */
export default function HistoryTimeline({ year, onYear, radar, onRadar, onClose, gapNote, fireMonth, onFireMonth, maxYear = HISTORY_LAST, minYear = HISTORY_FIRST, compare = null, onCompare }: Props) {
  const [last, setLast] = useState(HISTORY_LAST);
  const cur = Math.max(minYear, Math.min(maxYear, year ?? last));
  const go = (y: number) => { const v = Math.min(maxYear, Math.max(minYear, y)); setLast(v); onYear(v); };
  const share = (y: number) => (maxYear > minYear ? Math.min(1, Math.max(0, (y - minYear) / (maxYear - minYear))) : 0);
  const fires = fireMonth !== undefined && !!onFireMonth && year !== null && year >= FIRE_PIXEL_FIRST && year <= FIRE_PIXEL_LAST;
  const ticks = TICKS.filter((y) => y >= minYear && y <= maxYear);

  return (
    <div className="history" role="group" aria-label="Earth through the years">
      <div className="history-head">
        <b className="history-year">{year ?? 'All years'}</b>
        <span className="history-note" role="status">
          {radar ? 'Radar picture: bright = rough or built-up ground, dark = calm water. Gaps are places the satellite has not passed yet.'
            : year === null ? 'Move the slider to see the Earth of one year'
              : fires ? 'The burning regions are built from real fire detections from NASA satellites in the chosen month. The big fires of the year are named.'
                : gapNote && year < gapNote.before ? gapNote.text
                  : yearPicture(year)}
        </span>
        <div className="history-actions">
          {fires && (
            <label className="history-month" title="Real satellite fire detections of this month">
              <span className="sr-only">Month of the fire detections</span>
              <select value={fireMonth} onChange={(e) => onFireMonth!(Number(e.target.value))} aria-label="Month of the fire detections">
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </label>
          )}
          {onCompare && year !== null && year >= PHOTO_FIRST && !radar && (
            <>
              <button type="button" className="history-btn" aria-pressed={compare !== null} onClick={() => onCompare(compare !== null ? null : year === HISTORY_LAST ? PHOTO_FIRST : HISTORY_LAST)}>
                Compare years
              </button>
              {compare !== null && (
                <label className="history-month">
                  <span className="sr-only">Year on the right side</span>
                  <select value={compare} onChange={(e) => onCompare(Number(e.target.value))} aria-label="Year on the right side">
                    {Array.from({ length: HISTORY_LAST - PHOTO_FIRST + 1 }, (_, i) => PHOTO_FIRST + i).map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                </label>
              )}
            </>
          )}
          <button type="button" className="history-btn sar" aria-pressed={radar} onClick={() => onRadar(!radar)} title="Show the Earth as the Sentinel-1 radar sees it (last 10 days of passes)">
            SAR view
          </button>
          {year !== null && <button type="button" className="history-btn" onClick={() => { onCompare?.(null); onYear(null); }} title="Back to the map of today">Today</button>}
          <button type="button" className="history-x" onClick={onClose} aria-label="Close the year bar" title="Close the year bar"><IconClose size={12} /></button>
        </div>
      </div>
      <div className="history-main">
        <button type="button" className="history-step" onClick={() => go(cur - 1)} aria-label="One year back" title="One year back">‹</button>
        <div className="history-track">
          <div className="history-eras" aria-hidden="true">
            {ERAS.map((e) => <span key={e.look} className={`era-${e.look}`} style={{ flexGrow: share(e.to) - share(e.from) }} />)}
          </div>
          <input className="history-range" type="range" min={minYear} max={maxYear} step={1} value={cur} onChange={(e) => go(Number(e.target.value))} aria-label="Choose a year" aria-valuetext={year === null ? undefined : `${year}. ${yearPicture(year)}`} />
          <div className="history-ticks">
            {ticks.map((y) => (
              <button key={y} type="button" className={y === PHOTO_FIRST ? 'key' : undefined} style={{ '--at': share(y) } as CSSProperties} onClick={() => go(y)} aria-label={`Go to ${y}`}>{y}</button>
            ))}
          </div>
        </div>
        <button type="button" className="history-step" onClick={() => go(cur + 1)} aria-label="One year forward" title="One year forward">›</button>
      </div>
    </div>
  );
}
