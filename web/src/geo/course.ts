// Questions of the Türkiye and capital games.
import type { Question } from './lesson';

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
