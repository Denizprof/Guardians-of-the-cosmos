import { useEffect, useRef, useState } from 'react';
import type { TileOverlay } from '../map/overlays';
import { withNodataKey } from '../map/nodataKey';

/** First day of MODIS Terra true-colour imagery in NASA GIBS. */
export const HISTORY_START = '2000-02-24';
const DAY = 86_400_000;

const toDay = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY);
const toIso = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
/** Yesterday (UTC): today's daily mosaic is usually not complete yet. */
export const historyEnd = () => toIso(Math.floor(Date.now() / DAY) - 1);

/** The whole globe as NASA's satellite saw it on one day (MODIS Terra corrected reflectance, true colour). */
export function historyOverlay(date: string): TileOverlay {
  return {
    id: 'history-truecolor',
    // orbit gaps are solid black: keyed to transparent so today's map shows through them
    url: withNodataKey(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${date}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`),
    tileSize: 256,
    minzoom: 0,
    maxzoom: 9,
    opacity: 1,
    attribution: 'NASA GIBS, MODIS Terra',
  };
}

/** Clamp a day to the imagery range and keep it a real calendar day. */
export function clampDate(iso: string, end = historyEnd()): string {
  return toIso(Math.min(toDay(end), Math.max(toDay(HISTORY_START), toDay(iso))));
}

/** Same calendar day, n years later (29 Feb falls back to 28 Feb). */
export function addYears(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y + n, m - 1, d));
  if (t.getUTCMonth() !== m - 1) t.setUTCDate(0);
  return t.toISOString().slice(0, 10);
}

interface Props {
  /** The day shown, or null for today's cloud-free map. */
  date: string | null;
  onDate: (d: string | null) => void;
}

/**
 * "Earth through time": a date slider along the bottom. Pick any day since February 2000 and the globe shows
 * the real satellite picture of that day (clouds, snow, smoke, floods). Play steps one year at a time.
 */
export default function HistoryTimeline({ date, onDate }: Props) {
  const end = historyEnd();
  const [playing, setPlaying] = useState(false);
  const cur = date ?? end;
  const ref = useRef(cur);
  ref.current = cur;

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const next = addYears(ref.current, 1);
      if (toDay(next) > toDay(end)) {
        setPlaying(false);
        return;
      }
      onDate(next);
    }, 1600);
    return () => window.clearInterval(id);
  }, [playing, end, onDate]);

  const go = (iso: string) => {
    setPlaying(false);
    onDate(clampDate(iso, end));
  };
  const step = (days: number) => go(toIso(toDay(cur) + days));

  return (
    <div className="history" role="group" aria-label="Earth through time">
      <button
        type="button"
        className="history-play"
        onClick={() => {
          if (!playing && (!date || toDay(addYears(cur, 1)) > toDay(end))) onDate(HISTORY_START);
          setPlaying((p) => !p);
        }}
        aria-label={playing ? 'Pause' : 'Play the years'}
        title={playing ? 'Pause' : 'Play the years'}
      >
        {playing ? '❚❚' : '▶'}
      </button>
      <button type="button" className="history-step" onClick={() => go(addYears(cur, -1))} title="One year back" aria-label="One year back">«</button>
      <button type="button" className="history-step" onClick={() => step(-1)} title="One day back" aria-label="One day back">‹</button>
      <input
        className="history-range"
        type="range"
        min={toDay(HISTORY_START)}
        max={toDay(end)}
        step={1}
        value={toDay(cur)}
        onChange={(e) => go(toIso(Number(e.target.value)))}
        aria-label="Choose a day"
      />
      <button type="button" className="history-step" onClick={() => step(1)} title="One day forward" aria-label="One day forward">›</button>
      <button type="button" className="history-step" onClick={() => go(addYears(cur, 1))} title="One year forward" aria-label="One year forward">»</button>
      <input className="history-date mono" type="date" min={HISTORY_START} max={end} value={cur} onChange={(e) => e.target.value && go(e.target.value)} aria-label="Date" />
      {date && (
        <button type="button" className="history-step history-today" onClick={() => { setPlaying(false); onDate(null); }}>
          Today’s map
        </button>
      )}
      <span className="history-note">{date ? 'Real NASA satellite picture of this day' : 'Pick a day to see Earth as NASA’s satellite saw it'}</span>
    </div>
  );
}
