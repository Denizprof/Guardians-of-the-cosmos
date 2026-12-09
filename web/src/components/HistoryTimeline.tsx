import { useEffect, useRef, useState } from 'react';
import type { TileOverlay } from '../map/overlays';

/** Years with a cloud-free Sentinel-2 world mosaic from EOX. */
export const HISTORY_FIRST = 2017;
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
    attribution: `Sentinel-2 cloudless ${year} by EOX IT Services GmbH (contains modified Copernicus Sentinel data ${year})`,
  };
}

interface Props {
  /** The year shown, or null for today's map. */
  year: number | null;
  onYear: (y: number | null) => void;
}

/** "Earth through the years": step or play through yearly cloud-free pictures of the whole planet. */
export default function HistoryTimeline({ year, onYear }: Props) {
  const [playing, setPlaying] = useState(false);
  const cur = year ?? HISTORY_LAST;
  const ref = useRef(cur);
  ref.current = cur;

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      if (ref.current >= HISTORY_LAST) return setPlaying(false);
      onYear(ref.current + 1);
    }, 1800);
    return () => window.clearInterval(id);
  }, [playing, onYear]);

  const go = (y: number) => {
    setPlaying(false);
    onYear(Math.min(HISTORY_LAST, Math.max(HISTORY_FIRST, y)));
  };

  return (
    <div className="history" role="group" aria-label="Earth through the years">
      <button
        type="button"
        className="history-play"
        onClick={() => {
          if (!playing && (year === null || year >= HISTORY_LAST)) onYear(HISTORY_FIRST);
          setPlaying((p) => !p);
        }}
        aria-label={playing ? 'Pause' : 'Play the years'}
        title={playing ? 'Pause' : 'Play the years'}
      >
        {playing ? '❚❚' : '▶'}
      </button>
      <button type="button" className="history-step" onClick={() => go(cur - 1)} aria-label="One year back" title="One year back">‹</button>
      <input
        className="history-range"
        type="range"
        min={HISTORY_FIRST}
        max={HISTORY_LAST}
        step={1}
        value={cur}
        onChange={(e) => go(Number(e.target.value))}
        aria-label="Choose a year"
      />
      <button type="button" className="history-step" onClick={() => go(cur + 1)} aria-label="One year forward" title="One year forward">›</button>
      <b className="history-year mono">{year ?? '—'}</b>
      {year !== null && (
        <button type="button" className="history-step history-today" onClick={() => { setPlaying(false); onYear(null); }}>
          Today’s map
        </button>
      )}
      <span className="history-note">{year !== null ? 'Cloud-free satellite picture of the whole Earth in this year' : 'Pick a year to see how the Earth looked'}</span>
    </div>
  );
}
