import { useEffect, useMemo, useState } from 'react';
import { IconClose } from './icons';
import { CATEGORY_COLOR, CATEGORY_LABEL, CATALOGS, fmtDatePrecise, fmtEventDate, loadCatalog } from '../lib';
import { getLang, groupDigits, onLangChange, translate, type Lang } from '../i18n';
import { MAARIF, MEB_CURRICULA, type Bi } from '../content/maarif';
import type { Category, ContextEvent, SarEvent } from '../types';

/** Which bundled catalog holds past events of each investigation type. */
export const CATALOG_FOR: Partial<Record<Category, string>> = {
  earthquake: 'usgs-earthquakes',
  volcano: 'noaa-volcanoes',
  flood: 'gdacs-floods',
  wildfire: 'firms-fires',
};

const PAGE = 60;

/** Events of one type from the context feed and the type's catalog, newest first, without duplicates. */
export function eventsOfType(category: Category, context: ContextEvent[], catalog: ContextEvent[]): ContextEvent[] {
  const seen = new Map<string, ContextEvent>();
  for (const e of [...catalog, ...context]) if (e.category === category && !seen.has(e.id)) seen.set(e.id, e);
  return [...seen.values()].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

/** Turkish names that catalogs write in English. */
const ALIAS: Record<string, string[]> = { turkiye: ['turkiye', 'turkey'], japonya: ['japan'], endonezya: ['indonesia'], sili: ['chile'], meksika: ['mexico'], yunanistan: ['greece'], italya: ['italy'], iran: ['iran'], cin: ['china'], amerika: ['alaska', 'california', 'united states', 'usa'] };

/** Case- and accent-insensitive match on title, source and notes. */
export function matches(e: ContextEvent, q: string): boolean {
  if (!q.trim()) return true;
  const norm = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
  const hay = norm(`${e.title} ${translate(e.title, 'tr')} ${e.source} ${e.notes ?? ''} ${(e.date || '').slice(0, 4)}`);
  return norm(q).split(/\s+/).filter(Boolean).every((w) => (ALIAS[w] ?? [w]).some((a) => hay.includes(a)));
}

function useLang(): Lang {
  const [l, setL] = useState<Lang>(getLang());
  useEffect(() => onLangChange(setL), []);
  return l;
}

interface Props {
  event: SarEvent;
  context: ContextEvent[];
  onOpenInvestigation: (id: string) => void;
  onOpenEvent: (e: ContextEvent) => void;
  onClose: () => void;
}

/** "What has happened": the investigation type as a learning activity, with every past event of that type and a search. */
export default function CategoryExplorer({ event, context, onOpenInvestigation, onOpenEvent, onClose }: Props) {
  const lang = useLang();
  const t = (x: Bi) => x[lang];
  const tr = lang === 'tr';
  const count = (n: number) => (tr ? groupDigits(n.toLocaleString('en-US')) : n.toLocaleString('en-US'));
  const cat = event.category;
  const catalogId = CATALOG_FOR[cat];
  const [catalog, setCatalog] = useState<ContextEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    setCatalog([]);
    setError(null);
    if (!catalogId) return;
    let live = true;
    loadCatalog(catalogId)
      .then((c) => live && setCatalog(c.events))
      .catch((e) => live && setError(String(e.message || e)));
    return () => {
      live = false;
    };
  }, [catalogId]);

  useEffect(() => setShown(PAGE), [q, cat]);

  const all = useMemo(() => eventsOfType(cat, context, catalog), [cat, context, catalog]);
  const hits = useMemo(() => all.filter((e) => matches(e, q)), [all, q]);
  const act = MAARIF[cat];
  const source = CATALOGS.find((c) => c.id === catalogId)?.label;

  return (
    <aside className="panel cat-explorer" aria-label={tr ? 'Gerçekleşenler' : 'What has happened'} data-no-i18n>
      <div className="panel-head">
        <div className="kicker">
          <span className="dot" style={{ background: CATEGORY_COLOR[cat] }} />
          <span className="kicker-text">{tr ? 'Etkinlik · Gerçekleşenler' : 'Activity · What has happened'}</span>
          <button className="close" onClick={onClose} aria-label={tr ? 'Kapat' : 'Close'}>
            <IconClose />
          </button>
        </div>
        <h2 className="panel-title" tabIndex={-1}>{tr ? CATEGORY_TR[cat] ?? CATEGORY_LABEL[cat] : CATEGORY_LABEL[cat]}</h2>
        {act && <p className="muted small">{t(act.question)}</p>}
      </div>

      <div className="panel-body cat-body">
        <button type="button" className="cat-featured" data-tut="open-radar" onClick={() => onOpenInvestigation(event.id)}>
          <span className="inv-kicker">
            {tr ? 'NISAR radar incelemesi' : 'NISAR radar investigation'}
            <span className="mono faint">{event.date ? translate(fmtEventDate(event)) : ''}</span>
          </span>
          <span className="inv-title">{translate(event.title)}</span>
          <span className="inv-sub">{tr ? 'Öncesi / sonrası radarı aç →' : 'Open before / after radar →'}</span>
        </button>

        {act && (
          <section className="cat-section">
            <h3>{tr ? 'Etkinlik adımları' : 'Activity steps'}</h3>
            <ol className="cat-steps">
              {act.steps.map((s, i) => (
                <li key={i}>{t(s)}</li>
              ))}
            </ol>
          </section>
        )}

        <section className="cat-section">
          <h3>
            {tr ? 'Gerçekleşenler' : 'What has happened'} <span className="faint">({count(hits.length)})</span>
          </h3>
          <input
            className="cat-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tr ? 'Ülke, yer veya yıl ara…' : 'Search country, place or year…'}
            aria-label={tr ? 'Olaylarda ara' : 'Search events'}
          />
          {source && <p className="faint small">{tr ? 'Kaynak: ' : 'Source: '}{translate(source)}</p>}
          {error && <p className="warn small">{error}</p>}
          {!catalogId && !all.length && (
            <p className="muted small">
              {tr
                ? 'Bu tür için genel bir olay kataloğu yok; yukarıdaki NISAR incelemesi tek kayıttır.'
                : 'There is no global event catalog for this type; the NISAR investigation above is the only record.'}
            </p>
          )}
          {all.length > 0 && !hits.length && <p className="muted small">{tr ? 'Eşleşen olay yok.' : 'No matching events.'}</p>}
          <ul className="cat-list">
            {hits.slice(0, shown).map((e) => (
              <li key={e.id}>
                <button type="button" className="cat-row" onClick={() => onOpenEvent(e)}>
                  <span className="inv-title">{translate(e.title)}</span>
                  <span className="cat-meta mono faint">
                    {translate(fmtDatePrecise(e.date, e.date_precision))}
                    {typeof e.magnitude === 'number' && !/^M \d/.test(e.title) ? ` · M${e.magnitude.toFixed(1)}` : ''}
                    {typeof e.deaths === 'number' && e.deaths > 0 ? ` · ${count(e.deaths)} ${tr ? 'ölü' : 'deaths'}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {hits.length > shown && (
            <button type="button" className="btn small" onClick={() => setShown((n) => n + PAGE)}>
              {tr ? `Daha fazla göster (${hits.length - shown})` : `Show more (${hits.length - shown})`}
            </button>
          )}
        </section>

        {act && (
          <section className="cat-section">
            <h3>{tr ? 'Maarif Modeli bağlantıları' : 'Maarif Model links'}</h3>
            <dl className="cat-tags">
              <dt>{tr ? 'Beceriler' : 'Skills'}</dt>
              <dd>{act.skills.map(t).join(' · ')}</dd>
              <dt>{tr ? 'Okuryazarlıklar' : 'Literacies'}</dt>
              <dd>{act.literacies.map(t).join(' · ')}</dd>
              <dt>{tr ? 'Değerler' : 'Values'}</dt>
              <dd>{act.values.map(t).join(' · ')}</dd>
            </dl>
            <h3>{tr ? 'Hangi derslerde?' : 'Which courses?'}</h3>
            <table className="cat-courses">
              <thead>
                <tr>
                  <th>{tr ? 'Düzey' : 'Level'}</th>
                  <th>{tr ? 'Ders / bölüm' : 'Course / degree'}</th>
                  <th>{tr ? 'Konu' : 'Topic'}</th>
                </tr>
              </thead>
              <tbody>
                {act.courses.map((c, i) => (
                  <tr key={i}>
                    <td>{t(c.level)}</td>
                    <td>{t(c.course)}</td>
                    <td>{t(c.topic)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="faint small">
              {tr ? 'Konu eşleştirmeleri ekibimize aittir; kazanım kodları için ' : 'Topic links are ours; for learning-outcome codes see '}
              <a href={MEB_CURRICULA} target="_blank" rel="noreferrer">
                {tr ? 'MEB Türkiye Yüzyılı Maarif Modeli' : 'MEB Türkiye Yüzyılı Maarif Modeli'}
              </a>
              {tr ? ' sayfasına bakın.' : '.'}
            </p>
          </section>
        )}
      </div>
    </aside>
  );
}

const CATEGORY_TR: Partial<Record<Category, string>> = {
  earthquake: 'Deprem',
  flood: 'Sel',
  volcano: 'Yanardağ',
  wildfire: 'Orman yangını',
};
