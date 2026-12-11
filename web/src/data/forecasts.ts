/**
 * Published long-term earthquake FORECASTS (probabilities over a time window, from national hazard agencies and
 * peer-reviewed studies). Earthquakes cannot be predicted: nobody can say which year one will happen.
 * Each entry says what the source actually claims, nothing more.
 */
import type { Category } from '../types';

export interface Forecast {
  id: string;
  category: Category;
  region: string;
  country: string;
  lat: number;
  lon: number;
  /** Radius of the area drawn around the coordinates (km): the fault section or area the forecast is about. */
  radiusKm: number;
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
    id: 'marmara', category: 'earthquake', region: 'Istanbul / Marmara Sea', country: 'Turkey', lat: 40.85, lon: 28.9, radiusKm: 70, from: 2004, to: 2034,
    chance: 'about 62% (± 15%)', size: 'M 7 or larger',
    source: 'Parsons (2004), Journal of Geophysical Research', url: '',
    note: 'The North Anatolian Fault has not broken under the Marmara Sea since 1766.',
  },
  {
    id: 'kanto', category: 'earthquake', region: 'Tokyo / southern Kanto', country: 'Japan', lat: 35.6, lon: 139.8, radiusKm: 60, from: 2020, to: 2050,
    chance: 'about 70%', size: 'M 7 class',
    source: 'Headquarters for Earthquake Research Promotion (HERP), Japan', url: 'https://www.jishin.go.jp/en/',
  },
  {
    id: 'nankai', category: 'earthquake', region: 'Nankai Trough', country: 'Japan', lat: 33.0, lon: 135.5, radiusKm: 220, from: 2025, to: 2055,
    chance: 'about 80%', size: 'M 8 to 9',
    source: 'Headquarters for Earthquake Research Promotion (HERP), Japan', url: 'https://www.jishin.go.jp/en/',
  },
  {
    id: 'bayarea', category: 'earthquake', region: 'San Francisco Bay Area', country: 'United States', lat: 37.7, lon: -122.2, radiusKm: 50, from: 2014, to: 2043,
    chance: 'about 72%', size: 'M 6.7 or larger',
    source: 'USGS UCERF3 (Working Group on California Earthquake Probabilities)', url: 'https://www.usgs.gov/programs/earthquake-hazards',
  },
  {
    id: 'cascadia', category: 'earthquake', region: 'Cascadia subduction zone', country: 'United States / Canada', lat: 44.5, lon: -125.0, radiusKm: 350, from: 2025, to: 2075,
    chance: 'about 10 to 15%', size: 'M 9 (whole margin)',
    source: 'USGS, based on Goldfinger et al. (2012)', url: 'https://www.usgs.gov/programs/earthquake-hazards',
    note: 'The southern part alone has a higher chance of a smaller M 8+ event.',
  },
  {
    id: 'alpine', category: 'earthquake', region: 'Alpine Fault', country: 'New Zealand', lat: -43.5, lon: 169.8, radiusKm: 150, from: 2021, to: 2071,
    chance: 'about 75%', size: 'M 8 class',
    source: 'Howarth et al. (2021), Science Advances', url: '',
  },
  {
    id: 'reykjanes', category: 'volcano', region: 'Reykjanes Peninsula', country: 'Iceland', lat: 63.88, lon: -22.4, radiusKm: 40, from: 2021, to: 2050,
    chance: 'not quantified: repeated eruptions expected', size: 'fissure eruptions',
    source: 'Icelandic Met Office', url: 'https://en.vedur.is/',
    note: 'A new eruption cycle began in 2021. The Met Office expects eruptions on and off for years to decades. It gives no probability.',
  },
  {
    id: 'flegrei', category: 'volcano', region: 'Campi Flegrei (near Naples)', country: 'Italy', lat: 40.83, lon: 14.14, radiusKm: 15, from: 2025, to: 2050,
    chance: 'not quantified: under close watch', size: 'caldera unrest',
    source: 'INGV Osservatorio Vesuviano', url: 'https://www.ov.ingv.it/',
    note: 'The ground has been rising and shaking more since 2005. Scientists watch it closely; no eruption date or probability is given.',
  },
  {
    id: 'sealevel', category: 'flood', region: 'Tropical coasts (example: Jakarta)', country: 'Indonesia', lat: -6.2, lon: 106.8, radiusKm: 40, from: 2025, to: 2050,
    chance: 'once-a-century sea floods become about yearly', size: 'extreme sea level events',
    source: 'IPCC Special Report on the Ocean and Cryosphere (2019)', url: 'https://www.ipcc.ch/srocc/',
    note: 'The report says this for many tropical coastal places, not for Jakarta alone. Jakarta is shown as an example.',
  },
  {
    id: 'amazon', category: 'deforestation', region: 'Amazon rainforest', country: 'Brazil and neighbours', lat: -5.0, lon: -60.0, radiusKm: 500, from: 2018, to: 2050,
    chance: 'tipping point at 20 to 25% forest loss', size: 'forest turning to savanna',
    source: 'Lovejoy and Nobre (2018), Science Advances', url: '',
    note: 'The authors warn that passing roughly 20 to 25% loss could flip large parts of the forest. It is a warning level, not a date.',
  },
  {
    id: 'boreal', category: 'wildfire', region: 'Arctic and boreal forests', country: 'Siberia, Canada, Alaska', lat: 64.0, lon: 110.0, radiusKm: 800, from: 2022, to: 2050,
    chance: 'extreme fires about 30% more by 2050', size: 'extreme wildfire events',
    source: 'UNEP, Spreading like Wildfire (2022)', url: 'https://www.unep.org/resources/report/spreading-like-wildfire-rising-threat-extraordinary-landscape-fires',
    note: 'The report gives global numbers (+14% by 2030, +30% by 2050) and names the Arctic as a growing risk area.',
  },
];
