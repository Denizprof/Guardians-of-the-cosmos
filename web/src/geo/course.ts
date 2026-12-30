// The course around the geography tools: tasks that tick themselves, scores, the lesson link, quiz questions.
import type { Question } from './lesson';

export type Kind = 'climateclass' | 'climatechart' | 'country' | 'size' | 'sun' | 'region' | 'score';
export interface Event { kind: Kind; value: string; score?: number }
interface Results { done: Partial<Record<Kind, string[]>>; scores: Record<string, number> }

const KEY = 'gsar-course';
const empty = (): Results => ({ done: {}, scores: {} });
let cache: Results | null = null;
const listeners = new Set<() => void>();

export function results(): Results {
  if (cache) return cache;
  try {
    cache = { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    cache = empty();
  }
  return cache!;
}
function save(next: Results) {
  cache = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked: kept for this visit */ }
  listeners.forEach((f) => f());
}
export function record({ kind, value, score }: Event) {
  const r = results();
  if (score !== undefined) {
    if (score > (r.scores[value] ?? -1)) save({ ...r, scores: { ...r.scores, [value]: score } });
    return;
  }
  const seen = r.done[kind] ?? [];
  if (!seen.includes(value)) save({ ...r, done: { ...r.done, [kind]: [...seen, value].slice(-20) } });
}
export function reset() {
  cache = null;
  try { localStorage.removeItem(KEY); } catch { /* nothing to remove */ }
  listeners.forEach((f) => f());
}
export function onResults(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

export type LessonTool = 'sun' | 'climate' | 'quiz' | 'plates' | 'coords' | 'countries' | 'landforms' | 'climatemap' | 'population' | 'size' | 'regions';
export interface Task { id: string; tool: LessonTool; text: string; met: (done: Results['done'], scores: Results['scores']) => boolean }
export const TASKS: Task[] = [
  { id: 'mediterranean', tool: 'climatemap', text: 'Find a place with a Mediterranean climate and click it.', met: (d) => !!d.climateclass?.some((c) => c.startsWith('Cs')) },
  { id: 'compare', tool: 'climate', text: 'Compare the climate charts of two places.', met: (d) => (d.climatechart?.length ?? 0) >= 2 },
  { id: 'neighbours', tool: 'countries', text: 'Click Türkiye, then one of its neighbours.', met: (d) => !!d.country?.includes('TUR') && ['GRC', 'BGR', 'GEO', 'ARM', 'IRN', 'IRQ', 'SYR', 'AZE'].some((c) => d.country!.includes(c)) },
  { id: 'size', tool: 'size', text: 'Drag a country to another place and compare its size.', met: (d) => !!d.size?.length },
  { id: 'solstice', tool: 'sun', text: 'Look at night and day on 21 June and on 21 December.', met: (d) => ['06-21', '12-21'].every((x) => d.sun?.includes(x)) },
  { id: 'regions', tool: 'regions', text: 'Click three different regions of Türkiye.', met: (d) => (d.region?.length ?? 0) >= 3 },
  { id: 'game', tool: 'quiz', text: 'Finish one round of the game.', met: (_, s) => Object.keys(s).length > 0 },
];
export const taskDone = (t: Task): boolean => t.met(results().done, results().scores);

const TOOLS: LessonTool[] = ['sun', 'climate', 'quiz', 'plates', 'coords', 'countries', 'landforms', 'climatemap', 'population', 'size', 'regions'];
export const lessonFromUrl = (search: string): LessonTool | null => {
  const v = new URLSearchParams(search).get('lesson') as LessonTool;
  return TOOLS.includes(v) ? v : null;
};
export const lessonLink = (href: string, tool: LessonTool): string => {
  const u = new URL(href);
  u.search = `?lesson=${tool}`;
  u.hash = '';
  return u.toString();
};

const q = (en: string, tr: string, lat: number, lon: number): Question => ({ en, tr, lat, lon });
export const TURKEY_QUIZ: Question[] = [
  q('Ankara', 'Ankara', 39.93, 32.86), q('İzmir', 'İzmir', 38.42, 27.14), q('Antalya', 'Antalya', 36.90, 30.70), q('Trabzon', 'Trabzon', 41.00, 39.72),
  q('Diyarbakır', 'Diyarbakır', 37.91, 40.24), q('Erzurum', 'Erzurum', 39.90, 41.27), q('Konya', 'Konya', 37.87, 32.48), q('Mount Ağrı', 'Ağrı Dağı', 39.70, 44.30),
  q('Lake Van', 'Van Gölü', 38.63, 42.90), q('Lake Tuz', 'Tuz Gölü', 38.75, 33.40), q('the Bosphorus', 'İstanbul Boğazı', 41.11, 29.06), q('the Dardanelles', 'Çanakkale Boğazı', 40.20, 26.40),
  q('Mount Erciyes', 'Erciyes Dağı', 38.53, 35.45), q('the mouth of the Kızılırmak river', 'Kızılırmak’ın denize döküldüğü yer', 41.73, 35.95), q('Cappadocia', 'Kapadokya', 38.64, 34.83), q('Pamukkale', 'Pamukkale', 37.92, 29.12),
];

export interface Capital { c: string; en: string; tr: string; cap: [string, string] | null; pop: number }
/** "Which country has this capital?" with three wrong countries, all of them well-known sizes. */
export function capitalQuestion(all: Capital[], lang: 'en' | 'tr', random = Math.random): { capital: string; answer: string; options: string[] } {
  // a capital whose status is disputed is not a quiz answer
  const known = all.filter((c) => c.cap && c.pop > 3_000_000 && c.c !== 'ISR' && c.c !== 'PSE');
  const pick = () => known[Math.floor(random() * known.length)];
  const right = pick();
  const options = new Set([right[lang]]);
  while (options.size < 4) options.add(pick()[lang]);
  return { capital: right.cap![lang === 'tr' ? 1 : 0], answer: right[lang], options: [...options].sort(() => random() - 0.5) };
}
