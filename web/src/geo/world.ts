// Countries, climate zones and true size. No drawing here.
import colors from './koppen.json';

type Lang = 'en' | 'tr';
type Pt = [number, number];
const RAD = Math.PI / 180;

const vec = (lon: number, lat: number) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
/** East, north and up at a place. */
const frame = ([lon, lat]: Pt) => [
  [-Math.sin(lon * RAD), Math.cos(lon * RAD), 0],
  [-Math.sin(lat * RAD) * Math.cos(lon * RAD), -Math.sin(lat * RAD) * Math.sin(lon * RAD), Math.cos(lat * RAD)],
  vec(lon, lat),
];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rings = (g: GeoJSON.Polygon | GeoJSON.MultiPolygon) => (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat());

/** The middle of the largest ring, so that far-away islands do not pull it out to sea. */
export function centroid(g: GeoJSON.Polygon | GeoJSON.MultiPolygon): Pt {
  const ring = rings(g).reduce((a, b) => (b.length > a.length ? b : a));
  const s = ring.slice(1).reduce((m, [lon, lat]) => { const v = vec(lon, lat); return [m[0] + v[0], m[1] + v[1], m[2] + v[2]]; }, [0, 0, 0]);
  return [Math.atan2(s[1], s[0]) / RAD, Math.atan2(s[2], Math.hypot(s[0], s[1])) / RAD];
}

/** Carries a shape from one place to another on the sphere: every distance in it stays as it was. */
export function moveShape(g: GeoJSON.Polygon | GeoJSON.MultiPolygon, from: Pt, to: Pt): GeoJSON.Polygon | GeoJSON.MultiPolygon {
  const a = frame(from), b = frame(to);
  const ring = (r: GeoJSON.Position[]) => {
    let last = to[0];
    return r.map(([lon, lat]) => {
      const v = vec(lon, lat);
      const [e, n, u] = a.map((axis) => dot(v, axis));
      const w = [0, 1, 2].map((i) => e * b[0][i] + n * b[1][i] + u * b[2][i]);
      let x = Math.atan2(w[1], w[0]) / RAD;
      x += 360 * Math.round((last - x) / 360); // next to the point before: no jump at the date line
      last = x;
      return [x, Math.asin(Math.max(-1, Math.min(1, w[2]))) / RAD];
    });
  };
  return g.type === 'Polygon' ? { type: 'Polygon', coordinates: g.coordinates.map(ring) } : { type: 'MultiPolygon', coordinates: g.coordinates.map((p) => p.map(ring)) };
}

export const KOPPEN_COLORS: Record<string, string> = colors;
export function climateCode(r: number, g: number, b: number): string | null {
  for (const [code, hex] of Object.entries(KOPPEN_COLORS)) {
    if ([r, g, b].every((v, i) => Math.abs(v - parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)) <= 2)) return code;
  }
  return null;
}

const GROUP: Record<string, [string, string]> = {
  A: ['Tropical', 'Tropikal'], B: ['Dry', 'Kurak'], C: ['Temperate', 'Ilıman'], D: ['Continental', 'Karasal'], E: ['Polar', 'Kutup'],
};
const EXACT: Record<string, [string, string]> = {
  Af: ['Tropical rainforest: rain all year', 'Ekvatoral yağmur ormanı iklimi: her mevsim yağışlı'],
  Am: ['Tropical monsoon', 'Tropikal muson iklimi'],
  Aw: ['Tropical savanna: dry winter', 'Savan iklimi: kışı kurak'],
  As: ['Tropical savanna: dry summer', 'Savan iklimi: yazı kurak'],
  BWh: ['Hot desert', 'Sıcak çöl iklimi'], BWk: ['Cold desert', 'Soğuk çöl iklimi'],
  BSh: ['Hot steppe (semi-dry)', 'Sıcak step (yarı kurak) iklimi'], BSk: ['Cold steppe (semi-dry)', 'Soğuk step (yarı kurak) iklimi'],
  Csa: ['Mediterranean: mild winter, hot dry summer', 'Akdeniz iklimi: kışı ılık, yazı kurak ve sıcak'],
  Csb: ['Mediterranean: mild winter, warm dry summer', 'Akdeniz iklimi: kışı ılık, yazı kurak ve ılık'],
  Cfb: ['Oceanic: rain all year, cool summer', 'Okyanusal iklim: her mevsim yağışlı, yazı serin'],
  Cfa: ['Humid temperate: rain all year, hot summer', 'Nemli ılıman iklim: her mevsim yağışlı, yazı sıcak'],
  ET: ['Tundra', 'Tundra iklimi'], EF: ['Ice cap', 'Buzul iklimi'],
};
const DRY: Record<string, [string, string]> = { s: ['dry summer', 'yazı kurak'], w: ['dry winter', 'kışı kurak'], f: ['rain all year', 'her mevsim yağışlı'] };
const SUMMER: Record<string, [string, string]> = { a: ['hot summer', 'yazı sıcak'], b: ['warm summer', 'yazı ılık'], c: ['short cool summer', 'yazı kısa ve serin'], d: ['very cold winter', 'kışı çok sert'] };

export function climateName(code: string, lang: Lang): string {
  const i = lang === 'tr' ? 1 : 0;
  if (EXACT[code]) return EXACT[code][i];
  return `${GROUP[code[0]][i]}${lang === 'tr' ? ' iklim' : ' climate'}: ${DRY[code[1]][i]}, ${SUMMER[code[2]][i]}`;
}

/** `[ISO 639-3, English name]` in the page's language, where the browser knows it. */
export function languageName([code, english]: [string, string], lang: Lang): string {
  if (lang === 'en') return english;
  try {
    return new Intl.DisplayNames([lang], { type: 'language', fallback: 'none' }).of(code) ?? english;
  } catch {
    return english;
  }
}
