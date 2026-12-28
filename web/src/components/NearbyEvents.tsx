import { useEffect, useState } from 'react';
import { CATALOGS, loadCatalog } from '../lib';
import { eventsNear, NEAR_KM } from '../nearby';
import type { ContextEvent } from '../types';

const PAGE = 8;

/** "My place": what our event lists hold around the searched point, as a short timeline. */
export default function NearbyEvents({ lat, lon, onShow }: { lat: number; lon: number; onShow: (e: ContextEvent) => void }) {
  const [all, setAll] = useState<ContextEvent[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [copied, setCopied] = useState<boolean | null>(null);
  const share = () => {
    const url = `${location.origin}${location.pathname}#/p/${lat.toFixed(4)},${lon.toFixed(4)}`;
    Promise.resolve(navigator.clipboard?.writeText(url)).then(() => setCopied(!!navigator.clipboard), () => setCopied(false));
  };

  useEffect(() => {
    let live = true;
    Promise.allSettled(CATALOGS.map((c) => loadCatalog(c.id))).then((r) => {
      if (!live) return;
      setAll(r.flatMap((x) => (x.status === 'fulfilled' ? x.value.events : [])));
      setMissing(r.some((x) => x.status === 'rejected'));
    });
    return () => { live = false; };
  }, []);

  const near = all ? eventsNear(all, lat, lon) : [];
  return (
    <div className="section nearby">
      <h3>Events near this place</h3>
      <button type="button" className="link small" onClick={share}>Share this place</button>
      {copied !== null && <p className="muted small" role="status">{copied ? 'Link copied.' : 'Copy the address from the address bar.'}</p>}
      {!all ? (
        <p className="muted small" role="status">Loading the event lists…</p>
      ) : (
        <>
          <p className="muted small">{`Within ${NEAR_KM} km, newest first. Only what our lists hold: an empty list does not mean nothing happened.`}</p>
          {missing && <p className="muted small" role="status">Some event lists could not be loaded.</p>}
          {near.length === 0 && <p className="small">No records found near this place.</p>}
          <ul className="nearby-list">
            {near.slice(0, shown).map(({ event, km }) => (
              <li key={event.id}>
                <button type="button" className="link" onClick={() => onShow(event)}>{event.title}</button>
                <span className="muted small mono">{`${event.date.slice(0, 10)} · ${Math.round(km)} km`}</span>
              </li>
            ))}
          </ul>
          {near.length > shown && <button type="button" className="link small" onClick={() => setShown(shown + PAGE)}>Show more</button>}
        </>
      )}
    </div>
  );
}
