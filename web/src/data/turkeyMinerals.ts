/**
 * Main known mineral and rock deposits of Türkiye, by district. Locations are approximate (town level),
 * hand-collected from public MTA (General Directorate of Mineral Research and Exploration) summaries.
 * `w` = rough size of the field (1 small … 3 very large). For learning, not for prospecting.
 */
export interface MineralSite { name: string; lat: number; lon: number; w: number }
export interface Mineral { id: string; name: string; icon: string; color: string; what: string; sites: MineralSite[] }

export const MINERALS: Mineral[] = [
  {
    id: 'boron', name: 'Boron', icon: '🧪', color: '#c77dff',
    what: 'Türkiye has about 70% of the world’s boron. It is used in glass, phone screens, soap and rocket fuel.',
    sites: [
      { name: 'Kırka (Eskişehir)', lat: 39.29, lon: 30.53, w: 3 },
      { name: 'Emet (Kütahya)', lat: 39.34, lon: 29.26, w: 3 },
      { name: 'Bigadiç (Balıkesir)', lat: 39.39, lon: 28.13, w: 3 },
      { name: 'Kestelek (Bursa)', lat: 39.83, lon: 28.75, w: 1 },
    ],
  },
  {
    id: 'chromium', name: 'Chromium', icon: '⚙️', color: '#4cc9f0',
    what: 'Chromium makes steel shiny and rust-free (stainless steel, kitchen sinks).',
    sites: [
      { name: 'Guleman (Elazığ)', lat: 38.42, lon: 39.7, w: 3 },
      { name: 'Fethiye – Köyceğiz (Muğla)', lat: 36.9, lon: 28.9, w: 2 },
      { name: 'Orhaneli (Bursa)', lat: 39.9, lon: 28.99, w: 1 },
      { name: 'Aladağ (Adana)', lat: 37.55, lon: 35.4, w: 2 },
      { name: 'Kopdağı (Erzincan)', lat: 39.97, lon: 39.85, w: 1 },
      { name: 'Pozantı (Adana)', lat: 37.43, lon: 34.87, w: 1 },
    ],
  },
  {
    id: 'copper', name: 'Copper', icon: '🔌', color: '#f08c4a',
    what: 'Copper carries electricity well, so it is inside almost every cable and motor.',
    sites: [
      { name: 'Murgul (Artvin)', lat: 41.28, lon: 41.56, w: 2 },
      { name: 'Çayeli (Rize)', lat: 41.07, lon: 40.73, w: 2 },
      { name: 'Ergani (Diyarbakır)', lat: 38.27, lon: 39.75, w: 2 },
      { name: 'Küre (Kastamonu)', lat: 41.81, lon: 33.71, w: 1 },
      { name: 'Madenköy (Siirt)', lat: 37.94, lon: 41.95, w: 2 },
    ],
  },
  {
    id: 'gold', name: 'Gold', icon: '🥇', color: '#ffd23f',
    what: 'Gold does not rust. It is used in jewellery, coins and tiny parts of electronics.',
    sites: [
      { name: 'Çöpler – İliç (Erzincan)', lat: 39.45, lon: 38.57, w: 3 },
      { name: 'Kışladağ (Uşak)', lat: 38.48, lon: 29.15, w: 3 },
      { name: 'Efemçukuru (İzmir)', lat: 38.29, lon: 26.97, w: 1 },
      { name: 'Ovacık (İzmir)', lat: 39.13, lon: 27.29, w: 1 },
      { name: 'Mastra (Gümüşhane)', lat: 40.48, lon: 39.48, w: 1 },
      { name: 'Kirazlı (Çanakkale)', lat: 40.05, lon: 26.6, w: 1 },
    ],
  },
  {
    id: 'marble', name: 'Marble', icon: '🏛️', color: '#e9ecef',
    what: 'Marble is limestone changed by heat and pressure. Türkiye is one of the biggest marble sellers.',
    sites: [
      { name: 'İscehisar (Afyonkarahisar)', lat: 38.86, lon: 30.75, w: 3 },
      { name: 'Muğla', lat: 37.2, lon: 28.36, w: 2 },
      { name: 'Burdur', lat: 37.72, lon: 30.29, w: 2 },
      { name: 'Denizli', lat: 37.78, lon: 29.09, w: 2 },
      { name: 'Marmara Island (Balıkesir)', lat: 40.62, lon: 27.62, w: 2 },
      { name: 'Bilecik', lat: 40.15, lon: 29.98, w: 2 },
      { name: 'Elazığ', lat: 38.67, lon: 39.22, w: 1 },
    ],
  },
  {
    id: 'coal', name: 'Coal', icon: '⛏️', color: '#adb5bd',
    what: 'Coal is plants buried millions of years ago. It is burned in power plants, which pollutes the air.',
    sites: [
      { name: 'Zonguldak (hard coal)', lat: 41.45, lon: 31.79, w: 3 },
      { name: 'Afşin – Elbistan (Kahramanmaraş)', lat: 38.25, lon: 37.0, w: 3 },
      { name: 'Soma (Manisa)', lat: 39.19, lon: 27.61, w: 3 },
      { name: 'Tunçbilek (Kütahya)', lat: 39.62, lon: 29.48, w: 2 },
      { name: 'Çan (Çanakkale)', lat: 40.03, lon: 27.05, w: 1 },
      { name: 'Yatağan (Muğla)', lat: 37.34, lon: 28.14, w: 1 },
      { name: 'Karapınar (Konya)', lat: 37.72, lon: 33.55, w: 2 },
    ],
  },
  {
    id: 'iron', name: 'Iron', icon: '🔩', color: '#e5383b',
    what: 'Iron is the main part of steel: bridges, cars and buildings.',
    sites: [
      { name: 'Divriği (Sivas)', lat: 39.37, lon: 38.12, w: 3 },
      { name: 'Hekimhan – Hasançelebi (Malatya)', lat: 38.88, lon: 37.95, w: 2 },
      { name: 'Yahyalı (Kayseri)', lat: 38.1, lon: 35.36, w: 1 },
    ],
  },
];

export const TURKEY_FACTS: [string, string][] = [
  ['Surface area', '783,562 km²'],
  ['Highest point', 'Mount Ağrı, 5,137 m'],
  ['Longest river', 'Kızılırmak, 1,355 km'],
  ['Biggest lake', 'Lake Van, 3,713 km²'],
  ['Big fault lines', 'North Anatolian, East Anatolian, West Anatolian'],
];
