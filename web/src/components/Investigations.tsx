import { memo, useEffect, useState } from 'react';
import { IconClose } from './icons';
import { CATEGORY_COLOR, CATEGORY_LABEL } from '../lib';
import type { SarEvent } from '../types';
import { MAARIF } from '../content/maarif';
import { getLang, onLangChange } from '../i18n';

const TECHNIQUE: Record<SarEvent['technique'], string> = { insar: 'Ground motion', backscatter: 'Surface change', timeseries: 'Time series' };

function InvestigationCard({ e, onSelect }: { e: SarEvent; onSelect: (id: string) => void }) {
  return (
    <button type="button" className="inv-card" onClick={() => onSelect(e.id)} aria-label={CATEGORY_LABEL[e.category]}>
      <span className="inv-kicker">
        <span className="dot" style={{ background: CATEGORY_COLOR[e.category] }} />
        {CATEGORY_LABEL[e.category]}
      </span>
      {MAARIF[e.category] ? (
        <span className="inv-sub" data-no-i18n>
          {MAARIF[e.category]!.question[getLang()]}
        </span>
      ) : (
        <span className="inv-sub">
          {TECHNIQUE[e.technique]} · {e.layers.length} NISAR layers
        </span>
      )}
    </button>
  );
}

/** Landing strip: the curated investigations, one tap away, without a permanent panel. */
export const InvestigationStrip = memo(function InvestigationStrip({ events, onSelect }: { events: SarEvent[]; onSelect: (id: string) => void }) {
  const [lang, setLang] = useState(getLang());
  useEffect(() => onLangChange(setLang), []);
  if (!events.length) return null;
  return (
    <nav className="inv-strip" key={lang} aria-label="Investigations">
      {events.map((e) => (
        <InvestigationCard key={e.id} e={e} onSelect={onSelect} />
      ))}
    </nav>
  );
});

export const InvestigationsMenu = memo(function InvestigationsMenu({ events, selectedId, activeCategory, onSelect, onClose }: { events: SarEvent[]; selectedId: string | null; activeCategory?: string | null; onSelect: (id: string) => void; onClose: () => void }) {
  const [lang, setLang] = useState(getLang());
  useEffect(() => onLangChange(setLang), []);
  // One row per activity type (earthquake, flood, ...): the first investigation of each type opens its activity panel.
  const types = events.filter((e, i) => events.findIndex((x) => x.category === e.category) === i);
  const current = events.find((e) => e.id === selectedId)?.category;
  return (
    <aside className="popover inv-menu" aria-label="Investigations list" key={lang}>
      <div className="popover-head">
        <h2>Activities</h2>
        <button className="close" onClick={onClose} aria-label="Close investigations list">
          <IconClose />
        </button>
      </div>
      <div className="popover-body">
        {types.map((e) => (
          <button key={e.category} type="button" data-tut={`type-${e.category}`} className={'inv-row' + (e.category === activeCategory ? ' on' : '')} aria-pressed={e.category === activeCategory} aria-current={e.category === current ? 'true' : undefined} onClick={() => onSelect(e.id)}>
            <span className="dot" style={{ background: CATEGORY_COLOR[e.category] }} />
            <span className="inv-title">{CATEGORY_LABEL[e.category]}</span>
            {MAARIF[e.category] && (
              <span className="what" data-no-i18n>
                {MAARIF[e.category]!.question[lang]}
              </span>
            )}
          </button>
        ))}
      </div>
    </aside>
  );
});
