/**
 * Published long-term earthquake FORECASTS (probabilities over a time window, from national hazard agencies and
 * peer-reviewed studies). Earthquakes cannot be predicted: nobody can say which year one will happen.
 * Each entry says what the source actually claims, nothing more.
 */
export interface Forecast {
  id: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  /** The window the probability applies to. */
  from: number;
  to: number;
  /** Probability of at least one event of this size in the window, as the source states it. */
  chance: string;
  size: string;
  source: string;
  url: string;
  note?: string;
}

export const FORECASTS: Forecast[] = [
  {
    id: 'marmara', region: 'Istanbul / Marmara Sea', country: 'Turkey', lat: 40.85, lon: 28.9, from: 2004, to: 2034,
    chance: 'about 62% (± 15%)', size: 'M 7 or larger',
    source: 'Parsons (2004), Journal of Geophysical Research', url: '',
    note: 'The North Anatolian Fault has not broken under the Marmara Sea since 1766.',
  },
  {
    id: 'kanto', region: 'Tokyo / southern Kanto', country: 'Japan', lat: 35.6, lon: 139.8, from: 2020, to: 2050,
    chance: 'about 70%', size: 'M 7 class',
    source: 'Headquarters for Earthquake Research Promotion (HERP), Japan', url: 'https://www.jishin.go.jp/en/',
  },
  {
    id: 'nankai', region: 'Nankai Trough', country: 'Japan', lat: 33.0, lon: 135.5, from: 2025, to: 2055,
    chance: 'about 80%', size: 'M 8 to 9',
    source: 'Headquarters for Earthquake Research Promotion (HERP), Japan', url: 'https://www.jishin.go.jp/en/',
  },
  {
    id: 'bayarea', region: 'San Francisco Bay Area', country: 'United States', lat: 37.7, lon: -122.2, from: 2014, to: 2043,
    chance: 'about 72%', size: 'M 6.7 or larger',
    source: 'USGS UCERF3 (Working Group on California Earthquake Probabilities)', url: 'https://www.usgs.gov/programs/earthquake-hazards',
  },
  {
    id: 'cascadia', region: 'Cascadia subduction zone', country: 'United States / Canada', lat: 44.5, lon: -125.0, from: 2025, to: 2075,
    chance: 'about 10 to 15%', size: 'M 9 (whole margin)',
    source: 'USGS, based on Goldfinger et al. (2012)', url: 'https://www.usgs.gov/programs/earthquake-hazards',
    note: 'The southern part alone has a higher chance of a smaller M 8+ event.',
  },
  {
    id: 'alpine', region: 'Alpine Fault', country: 'New Zealand', lat: -43.5, lon: 169.8, from: 2021, to: 2071,
    chance: 'about 75%', size: 'M 8 class',
    source: 'Howarth et al. (2021), Science Advances', url: '',
  },
];
