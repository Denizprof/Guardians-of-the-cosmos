import { useState } from 'react';
import type { TileOverlay } from '../map/overlays';

/** The slider starts where our event catalogs start (1900); satellite pictures exist only from HISTORY_IMAGE_FIRST. */
export const HISTORY_FIRST = 1900;
/** First year with a complete Sentinel-2 world mosaic from EOX (the one of 2017 is largely blank). */
export const HISTORY_IMAGE_FIRST = 2018;
export const HISTORY_LAST = 2025;

/**
 * The whole Earth in one year, cloud-free and without gaps (EOX Sentinel-2 cloudless yearly mosaic).
 * A daily picture was tried first, but its orbit gaps and clouds read as errors on a globe.
 */
export function historyOverlay(year: number): TileOverlay {
  return {
    id: 'history-truecolor',
    url: `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-${year}_3857/default/g/{z}/{y}/{x}.jpg`,
    tileSize: 256,
    minzoom: 0,
    maxzoom: 14,
    opacity: 1,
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

/** "Earth through the years": step through yearly cloud-free pictures of the whole planet. */
export default function HistoryTimeline({ year, onYear, radar, onRadar, onClose, gapNote, fireMonth, onFireMonth, maxYear = HISTORY_LAST, minYear = HISTORY_FIRST, compare = null, onCompare }: Props) {
  const [last, setLast] = useState(HISTORY_LAST);
  const cur = Math.max(minYear, Math.min(maxYear, year ?? last));
  const go = (y: number) => { const v = Math.min(maxYear, Math.max(minYear, y)); setLast(v); onYear(v); };

  return (
    <div className="history" role="group" aria-label="Earth through the years">
      <button type="button" className="history-x" onClick={onClose} aria-label="Close the year bar" title="Close the year bar">×</button>
      <button type="button" className="history-step" onClick={() => go(cur - 1)} aria-label="One year back" title="One year back">‹</button>
      <div className="history-track">
        <input
          className="history-range"
          type="range"
          min={minYear}
          max={maxYear}
          step={1}
          value={cur}
          onChange={(e) => go(Number(e.target.value))}
          aria-label="Choose a year"
        />
        <div className="history-ends mono" aria-hidden="true">
          <span>{minYear}</span>
          <span>{maxYear}</span>
        </div>
      </div>
      <button type="button" className="history-step" onClick={() => go(cur + 1)} aria-label="One year forward" title="One year forward">›</button>
      <button
        type="button"
        className={'history-step history-radar' + (radar ? ' on' : '')}
        aria-pressed={radar}
        onClick={() => onRadar(!radar)}
        title="Show the Earth as the Sentinel-1 radar sees it (last 10 days of passes)"
      >
        SAR view
      </button>
      {onCompare && year !== null && year >= HISTORY_IMAGE_FIRST && !radar && (
        <>
          <button type="button" className={'history-step history-radar' + (compare !== null ? ' on' : '')} aria-pressed={compare !== null} onClick={() => onCompare(compare !== null ? null : year === HISTORY_LAST ? HISTORY_IMAGE_FIRST : HISTORY_LAST)}>
            Compare years
          </button>
          {compare !== null && (
            <label className="history-month">
              <span className="sr-only">Year on the right side</span>
              <select value={compare} onChange={(e) => onCompare(Number(e.target.value))} aria-label="Year on the right side">
                {Array.from({ length: HISTORY_LAST - HISTORY_IMAGE_FIRST + 1 }, (_, i) => HISTORY_IMAGE_FIRST + i).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
          )}
        </>
      )}
      {fireMonth !== undefined && onFireMonth && year !== null && year >= FIRE_PIXEL_FIRST && year <= FIRE_PIXEL_LAST && (
        <label className="history-month" title="Real satellite fire detections of this month">
          <span className="sr-only">Month of the fire detections</span>
          <select value={fireMonth} onChange={(e) => onFireMonth(Number(e.target.value))} aria-label="Month of the fire detections">
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </label>
      )}
      <span className="history-note">
        {radar ? (
          'Radar picture: bright = rough or built-up ground, dark = calm water. Gaps are places the satellite has not passed yet.'
        ) : fireMonth !== undefined && year !== null && year >= FIRE_PIXEL_FIRST && year <= FIRE_PIXEL_LAST ? (
          <>
            <b className="mono history-note-year">{year}</b>
            <span>The burning regions are built from real fire detections from NASA satellites in the chosen month. The big fires of the year are named.</span>
          </>
        ) : year !== null && gapNote && year < gapNote.before ? (
          <>
            <b className="mono history-note-year">{year}</b>
            <span>{gapNote.text}</span>
          </>
        ) : year !== null && year < HISTORY_IMAGE_FIRST ? (
          <>
            <b className="mono history-note-year">{year}</b>
            <span>No satellite photo of this year exists. The globe is black and white, with the borders and the events recorded in that year.</span>
          </>
        ) : year !== null ? (
          <>
            <b className="mono history-note-year">{year}</b>
            <span>Cloud-free satellite picture of the whole Earth in this year, with its recorded events</span>
          </>
        ) : (
          'Move the slider to see one year. Until then, events from all years are shown together'
        )}
      </span>
    </div>
  );
}
