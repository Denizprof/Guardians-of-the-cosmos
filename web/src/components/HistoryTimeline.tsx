import { useEffect, useRef, useState } from 'react';
import { CATEGORY_COLOR, CATEGORY_LABEL, MAP_KEY } from '../lib';

interface Props {
  min: number;
  max: number;
  years: [number, number];
  count: number;
  onYears: (y: [number, number]) => void;
}

/**
 * "Earth's history" slider along the bottom: drag (or press play) from the oldest record to today and the
 * globe fills up with every event that had happened by that year.
 */
export default function HistoryTimeline({ min, max, years, count, onYears }: Props) {
  const [playing, setPlaying] = useState(false);
  const year = years[1];
  const yearRef = useRef(year);
  yearRef.current = year;

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const next = yearRef.current + 2;
      if (next >= max) {
        onYears([min, max]);
        setPlaying(false);
      } else onYears([min, next]);
    }, 220);
    return () => window.clearInterval(id);
  }, [playing, min, max, onYears]);

  const play = () => {
    if (!playing && year >= max) onYears([min, min]);
    setPlaying((p) => !p);
  };

  return (
    <div className="history" role="group" aria-label="Earth's history timeline">
      <button type="button" className="history-play" onClick={play} aria-label={playing ? 'Pause' : 'Play history'} title={playing ? 'Pause' : 'Play history'}>
        {playing ? '❚❚' : '▶'}
      </button>
      <span className="history-edge mono">{min}</span>
      <input
        className="history-range"
        type="range"
        min={min}
        max={max}
        step={1}
        value={year}
        onChange={(e) => {
          setPlaying(false);
          onYears([min, Number(e.target.value)]);
        }}
        aria-label="Show events up to year"
      />
      <span className="history-edge mono">{max}</span>
      <span className="history-now">
        <b className="mono">{year}</b>
        <span className="history-count">
          {count.toLocaleString()} <span>events so far</span>
        </span>
      </span>
      <ul className="history-key" aria-label="Colour key">
        {MAP_KEY.map((c) => (
          <li key={c}>
            <span className="dot" style={{ background: CATEGORY_COLOR[c] }} />
            {CATEGORY_LABEL[c]}
          </li>
        ))}
      </ul>
    </div>
  );
}
