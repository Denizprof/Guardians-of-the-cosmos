import { ZONES } from '../map/placeData';

/** A 2D side view of the ground along a line. The surface is coloured by height (life zones); the inside is plain, because the heights say nothing about the rock. */
export default function MountainProfile({ heights, widthKm, onClose }: { heights: number[]; widthKm: number; onClose: () => void }) {
  const W = 340, H = 170, top = 12, bottom = 22;
  const max = Math.max(...heights), min = Math.min(0, ...heights);
  const yOf = (h: number) => top + (1 - (h - min) / Math.max(1, max - min)) * (H - top - bottom);
  const xOf = (i: number) => (i / (heights.length - 1)) * W;
  const ground = heights.map((h, i) => `${xOf(i).toFixed(1)},${yOf(h).toFixed(1)}`).join(' ');
  const shape = `0,${H - bottom} ${ground} ${W},${H - bottom}`;
  const peak = heights.indexOf(max);
  const used = ZONES.filter((z, i) => max >= z.from && (ZONES[i + 1]?.from ?? Infinity) > min);
  return (
    <div className="mprofile" role="dialog" aria-label="Mountain side view">
      <div className="mprofile-head">
        <strong>Mountain side view</strong>
        <button type="button" className="maptool-undo" onClick={onClose}>Close</button>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Side view of the ground; its surface is coloured by height">
        <defs>
          <clipPath id="mp-clip"><polygon points={shape} /></clipPath>
          <mask id="mp-skin" maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}><polyline points={ground} fill="none" stroke="#fff" strokeWidth="18" strokeLinejoin="round" /></mask>
        </defs>
        <rect x="0" y="0" width={W} height={H} fill="#0b1626" />
        <polygon points={shape} fill="#2a3040" />
        <g clipPath="url(#mp-clip)"><g mask="url(#mp-skin)">
          {ZONES.map((z, i) => {
            const y1 = yOf(Math.min(max, ZONES[i + 1]?.from ?? max + 1));
            const y2 = yOf(Math.max(min, z.from));
            return y2 > y1 ? <rect key={z.name} x="0" y={y1} width={W} height={y2 - y1} fill={z.color} /> : null;
          })}
        </g></g>
        <polyline points={ground} fill="none" stroke="#fff" strokeWidth="1.2" />
        <circle cx={xOf(peak)} cy={yOf(max)} r="3" fill="#ffd23f" />
        <text x={Math.min(W - 70, Math.max(4, xOf(peak) - 30))} y={Math.max(10, yOf(max) - 5)} fill="#ffd23f" fontSize="11">▲ {Math.round(max)} m</text>
        <text x="4" y={H - 6} fill="#9fb0cc" fontSize="10">W</text>
        <text x={W - 12} y={H - 6} fill="#9fb0cc" fontSize="10">E</text>
        <text x={W / 2 - 18} y={H - 6} fill="#9fb0cc" fontSize="10">{Math.round(widthKm)} km</text>
      </svg>
      <ul className="mprofile-legend">
        {used.reverse().map((z) => (
          <li key={z.name}><span style={{ background: z.color }} aria-hidden="true" /><b>{z.name}</b> <span>{z.note}</span></li>
        ))}
      </ul>
      <p className="mprofile-tip">Higher means colder: about 6 °C cooler every 1000 m. That is why the zones change as you go up.</p>
    </div>
  );
}
