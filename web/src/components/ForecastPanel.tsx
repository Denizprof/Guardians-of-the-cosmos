import { IconClose } from './icons';
import type { Forecast } from '../data/forecasts';
import { fmtCoord } from '../lib';

const EVENT_WORD: Partial<Record<Forecast['category'], string>> = {
  earthquake: 'Nobody can say in which year an earthquake will happen. These are published probabilities over a time window.',
  volcano: 'Nobody can say in which year a volcano will erupt. These are published estimates over a time window.',
  flood: 'Nobody can say in which year a flood will happen. These are published estimates over a time window.',
  wildfire: 'Nobody can say in which year a fire season will turn extreme. These are published estimates over a time window.',
  deforestation: 'Nobody can say in which year a forest will pass its tipping point. These are published estimates over a time window.',
};

interface Props {
  forecast: Forecast | null;
  onClose: () => void;
}

/** Prediction lens panel: the forecast the visitor clicked, or the list of all of them. Always labelled as a forecast. */
export default function ForecastPanel({ forecast: f, onClose }: Props) {
  return (
    <section className="panel" aria-label="Prediction lens">
      <header className="panel-head">
        <div className="kicker">
          <span className="kicker-text">Prediction lens</span>
          <button className="close" onClick={onClose} aria-label="Close panel"><IconClose /></button>
        </div>
        <h2>{f?.region}</h2>
      </header>
      <div className="panel-body">
        <div className="section">
          <p className="callout warn"><b>Forecast only, not a prediction.</b> {(f && EVENT_WORD[f.category]) ?? 'These are published estimates over a time window, not predictions of a date.'}</p>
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
          </div>
        ) : null}
      </div>
    </section>
  );
}
