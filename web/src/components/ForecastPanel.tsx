import { IconClose } from './icons';
import { FORECASTS, type Forecast } from '../data/forecasts';
import { fmtCoord } from '../lib';

interface Props {
  forecast: Forecast | null;
  onPick: (id: string) => void;
  onClose: () => void;
}

/** Prediction lens panel: the forecast the visitor clicked, or the list of all of them. Always labelled as a forecast. */
export default function ForecastPanel({ forecast: f, onPick, onClose }: Props) {
  return (
    <section className="panel" aria-label="Prediction lens">
      <header className="panel-head">
        <div className="kicker">
          <span className="kicker-text">Prediction lens</span>
          <button className="close" onClick={onClose} aria-label="Close panel"><IconClose /></button>
        </div>
        <h2>{f ? f.region : 'Where scientists expect the next big earthquakes'}</h2>
      </header>
      <div className="panel-body">
        <div className="section">
          <p className="callout warn"><b>Forecast only, not a prediction.</b> Nobody can say in which year an earthquake will happen. These are published probabilities over a time window.</p>
        </div>
        {f ? (
          <div className="section">
            <dl className="credits">
              <dt>Where</dt><dd>{f.region}, {f.country}</dd>
              <dt>Coordinates</dt><dd className="mono">{fmtCoord(f.lon, f.lat)}</dd>
              <dt>Window</dt><dd>{f.from} to {f.to}</dd>
              <dt>Chance in that window</dt><dd>{f.chance}</dd>
              <dt>Size</dt><dd>{f.size}</dd>
              <dt>Source</dt><dd>{f.url ? <a href={f.url} target="_blank" rel="noopener">{f.source}</a> : f.source}</dd>
            </dl>
            {f.note && <p className="muted">{f.note}</p>}
            <button type="button" className="btn" onClick={() => onPick('')}>All forecasts</button>
          </div>
        ) : (
          <div className="section">
            {FORECASTS.map((x) => (
              <button key={x.id} onClick={() => onPick(x.id)} className="obs inv-row">
                <span className="dot" style={{ background: '#ff7a1a' }} />
                <span className="inv-title">{x.region}</span>
                <span className="what">{x.size} · {x.from} to {x.to} · {x.chance}</span>
              </button>
            ))}
            <p className="muted">Click an orange region on the globe, or one of these, for the details.</p>
          </div>
        )}
      </div>
    </section>
  );
}
