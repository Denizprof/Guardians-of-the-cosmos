/**
 * Turkish for the titles that catalogs write in English ("M 6.4 - 30 km WSW of Lata, Solomon Islands") and for
 * country names, today's and historical. Country names come from the browser's own list (Intl.DisplayNames), so
 * nothing is kept by hand but the names it does not know. A place with no rule stays as the catalog wrote it.
 */
let countries: Map<string, string> | null = null;
/** Names the browser's list lacks: other spellings, old states, colonies (from the historical border maps), seas. */
const EXTRA: Record<string, string> = {
  Turkey: 'Türkiye', 'Republic of Turkey': 'Türkiye', 'United States of America': 'ABD', 'United States': 'ABD', USA: 'ABD', Usa: 'ABD', 'Ivory Coast': 'Fildişi Sahili', Congo: 'Kongo',
  'Gambia, The': 'Gambiya', 'Korea, Republic of': 'Güney Kore', "Korea, Democratic People's Republic of": 'Kuzey Kore', 'Tanzania, United Republic of': 'Tanzanya', Burma: 'Burma', Byelarus: 'Belarus', 'White Russia': 'Beyaz Rusya',
  Macedonia: 'Makedonya', Swaziland: 'Svaziland', Zaire: 'Zaire', 'Czech Republic': 'Çek Cumhuriyeti', 'Hong Kong': 'Hong Kong', Myanmar: 'Myanmar', Korea: 'Kore', Tibet: 'Tibet', Xinjiang: 'Sincan', Manchuria: 'Mançurya',
  USSR: 'SSCB', 'Russian Empire': 'Rus İmparatorluğu', 'Ottoman Empire': 'Osmanlı İmparatorluğu', 'Ottoman Sultanate': 'Osmanlı Devleti', 'Austro-Hungarian Empire': 'Avusturya-Macaristan', 'Austria Hungary': 'Avusturya-Macaristan', 'German Empire': 'Alman İmparatorluğu',
  'East Germany': 'Doğu Almanya', 'West Germany': 'Batı Almanya', 'East Prussia': 'Doğu Prusya', Czechoslovakia: 'Çekoslovakya', Yugoslavia: 'Yugoslavya', 'Sweden–Norway': 'İsveç-Norveç', 'Bosnia-Herzegovina': 'Bosna-Hersek', Danzig: 'Danzig',
  'Kingdom of Italy': 'İtalya Krallığı', 'Empire of Japan': 'Japon İmparatorluğu', 'Imperial Japan': 'Japon İmparatorluğu', 'Manchu Empire': 'Mançu İmparatorluğu', 'Chinese warlords': 'Çin (savaş ağaları)', 'Chinese Warlords': 'Çin (savaş ağaları)',
  Persia: 'İran', Siam: 'Siyam', Ceylon: 'Seylan', Abyssinia: 'Habeşistan', Hejaz: 'Hicaz', Hail: 'Hail', Arabia: 'Arabistan', 'Trucial Oman': 'Ateşkes Umanı', 'Muscat and Oman': 'Maskat ve Umman',
  'British Raj': 'Britanya Hindistanı', 'British East Africa': 'Britanya Doğu Afrikası', 'British Somaliland': 'Britanya Somalilandı', 'British Guiana': 'Britanya Guyanası', 'Union of South Africa': 'Güney Afrika Birliği', 'United Kingdom of Great Britain and Ireland': 'Birleşik Krallık',
  'Anglo-Egyptian Sudan': 'İngiliz-Mısır Sudanı', 'Mandatory Palestine (GB)': 'Filistin Mandası', 'Mesopotamia (GB)': 'Mezopotamya', 'Dominion of Newfoundland': 'Newfoundland',
  'French West Africa': 'Fransız Batı Afrikası', 'French Equatorial Africa': 'Fransız Ekvator Afrikası', 'French Indochina': 'Fransız Çinhindi', 'French Indo-China': 'Fransız Çinhindi', 'French Somaliland': 'Fransız Somalilandı', 'French Cameroons': 'Fransız Kamerunu',
  'Belgian Congo': 'Belçika Kongosu', 'Portuguese East Africa': 'Portekiz Doğu Afrikası', 'Portuguese Guinea': 'Portekiz Ginesi', 'Spanish Sahara': 'İspanyol Sahrası', 'Spanish Morocco': 'İspanyol Fası', 'Spanish Guinea': 'İspanyol Ginesi', 'Rio De Oro': 'Río de Oro',
  'Italian Somaliland': 'İtalyan Somalilandı', 'Dutch East Indies': 'Hollanda Doğu Hint Adaları', 'Netherlands Indies': 'Hollanda Doğu Hint Adaları', 'Dutch Guiana': 'Hollanda Guyanası', 'German South-West Africa': 'Alman Güneybatı Afrikası', 'German E. Africa (Tanganyika)': 'Alman Doğu Afrikası', Kamerun: 'Kamerun',
  Rhodesia: 'Rodezya', 'Northern Rhodesia': 'Kuzey Rodezya', 'Southern Rhodesia': 'Güney Rodezya', 'Gold Coast': 'Altın Sahili', Nyasaland: 'Nyasaland', 'Sokoto Caliphate': 'Sokoto Halifeliği', 'Sultanate of Zanzibar': 'Zanzibar Sultanlığı',
  'Northern Mariana Islands': 'Kuzey Mariana Adaları', 'Easter Island': 'Paskalya Adası', Crete: 'Girit', Alaska: 'Alaska', California: 'Kaliforniya', Siberia: 'Sibirya', Sumatra: 'Sumatra', Sicily: 'Sicilya', Hawaii: 'Hawaii',
};

export function trCountry(name: string): string | null {
  if (!countries) {
    countries = new Map();
    try {
      const en = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
      const tr = new Intl.DisplayNames(['tr'], { type: 'region', fallback: 'none' });
      for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
        const c = String.fromCharCode(a, b);
        const e = en.of(c);
        const t = tr.of(c);
        if (e && t) for (const n of new Set([e, e.replace(/ & /g, ' and '), e.replace(/^St\. /, 'Saint ')])) if (!countries.has(n)) countries.set(n, t);
      }
    } catch { /* an old browser without the list: only EXTRA applies */ }
    for (const [k, v] of Object.entries(EXTRA)) countries.set(k, v);
  }
  const hit = countries.get(name);
  if (hit) return hit;
  // "Angola (Portugal)", "Korea (USA)": a territory and who ruled it
  const m = /^(.+?) \((.+)\)$/.exec(name);
  const a = m && countries.get(m[1]);
  const by = m && (countries.get(m[2]) ?? { UK: 'Birleşik Krallık', GB: 'Birleşik Krallık', IT: 'İtalya', RU: 'Rusya', Soviet: 'SSCB' }[m[2]]);
  return a && by ? `${a} (${by})` : null;
}

const DIR: Record<string, string> = {
  N: 'kuzeyi', NNE: 'kuzey-kuzeydoğusu', NE: 'kuzeydoğusu', ENE: 'doğu-kuzeydoğusu', E: 'doğusu', ESE: 'doğu-güneydoğusu', SE: 'güneydoğusu', SSE: 'güney-güneydoğusu',
  S: 'güneyi', SSW: 'güney-güneybatısı', SW: 'güneybatısı', WSW: 'batı-güneybatısı', W: 'batısı', WNW: 'batı-kuzeybatısı', NW: 'kuzeybatısı', NNW: 'kuzey-kuzeybatısı',
};
const SIDE: Record<string, string> = { north: 'Kuzey', northern: 'Kuzey', south: 'Güney', southern: 'Güney', east: 'Doğu', eastern: 'Doğu', west: 'Batı', western: 'Batı', central: 'Orta', northeast: 'Kuzeydoğu', northeastern: 'Kuzeydoğu', northwest: 'Kuzeybatı', northwestern: 'Kuzeybatı', southeast: 'Güneydoğu', southeastern: 'Güneydoğu', southwest: 'Güneybatı', southwestern: 'Güneybatı' };
const SIDES = Object.keys(SIDE).sort((a, b) => b.length - a.length).join('|');
const of = (s: string) => SIDE[s.toLowerCase()];

/** A place as catalogs write it, in Turkish as far as the rules reach. */
export function trPlace(place: string): string {
  const s = place.trim();
  const c = trCountry(s);
  if (c) return c;
  let m: RegExpExecArray | null;
  if ((m = /^(\d+(?:\.\d+)?) km ([NSEW]{1,3}) of (.+)$/.exec(s)) && DIR[m[2]]) return `${trPlace(m[3])} (${m[1]} km ${DIR[m[2]]})`;
  if ((m = new RegExp(`^(${SIDES}) of (?:the )?(.+)$`, 'i').exec(s))) return `${trPlace(m[2])} yakını (${of(m[1]).toLocaleLowerCase('tr')})`;
  if ((m = new RegExp(`^off (?:the )?(?:(${SIDES}) )?coast of (?:the )?(.+)$`, 'i').exec(s))) return `${trPlace(m[2])}, ${m[1] ? `${of(m[1]).toLocaleLowerCase('tr')} ` : ''}kıyısı açıkları`;
  if ((m = new RegExp(`^near (?:the )?(?:(${SIDES}) )?coast of (?:the )?(.+)$`, 'i').exec(s))) return `${trPlace(m[2])}, ${m[1] ? `${of(m[1]).toLocaleLowerCase('tr')} ` : ''}kıyısı yakını`;
  if (s.includes(', ')) {
    const parts = s.split(', ');
    return parts.map((x) => trPlace(x)).join(', ');
  }
  if ((m = /^(?:the )?(.+) region$/i.exec(s))) return `${trPlace(m[1])} bölgesi`;
  if ((m = /^(?:the )?(.+) Islands$/.exec(s))) return `${m[1]} Adaları`;
  if ((m = /^(?:the )?(.+) Island$/.exec(s))) return `${m[1]} Adası`;
  if ((m = /^(?:the )?Sea of (.+)$/.exec(s))) return `${trCountry(m[1]) ?? m[1]} Denizi`;
  if ((m = /^(?:the )?Gulf of (.+)$/.exec(s))) return `${trPlace(m[1])} Körfezi`;
  if ((m = /^(?:the )?(.+) Sea$/.exec(s))) return `${m[1]} Denizi`;
  if ((m = new RegExp(`^(${SIDES}) (.+)$`, 'i').exec(s))) {
    const rest = trCountry(m[2]);
    if (rest) return `${of(m[1])} ${rest}`;
  }
  return s;
}

const ALERT: Record<string, string> = { red: 'kırmızı', orange: 'turuncu', green: 'yeşil' };

/** A catalog title in Turkish, or null when it has none of the known shapes. */
export function trEventTitle(t: string): string | null {
  let m: RegExpExecArray | null;
  if ((m = /^M (\d+(?:\.\d+)?) - (.+)$/.exec(t))) return `M ${m[1]} · ${trPlace(m[2])}`;
  if (/^\d+(?:\.\d+)? km [NSEW]{1,3} of /.test(t)) return trPlace(t);
  if ((m = /^Flood in (.+?)(?: (\d+))?\s*(?:\(GDACS (\w+) alert\))?$/.exec(t)) && !/ for | this year/.test(t)) {
    return `Sel, ${trPlace(m[1].replace(/\u00a0/g, ' '))}${m[2] ? ` ${m[2]}` : ''}${m[3] ? ` (GDACS ${ALERT[m[3].toLowerCase()] ?? m[3]} uyarı)` : ''}`;
  }
  if ((m = /^Wildfire in (.+?)(?: (\d+))?$/.exec(t))) return `Orman yangını, ${trPlace(m[1])}${m[2] ? ` ${m[2]}` : ''}`;
  if ((m = /^Thermal anomalies — (\d+) detections?, max FRP ([\d.]+) MW$/.exec(t))) return `Isıl anomali · ${m[1]} algılama, en yüksek yangın gücü ${m[2]} MW`;
  if ((m = /^Tsunami after (?:an? )?(M [\d.]+ )?(earthquake|volcanic eruption|landslide), (-?\d+) — (.+)$/.exec(t))) {
    const cause = { earthquake: 'depremden sonra', 'volcanic eruption': 'yanardağ patlamasından sonra', landslide: 'heyelandan sonra' }[m[2]];
    return `Tsunami, ${m[3]} · ${trPlace(m[4])} (${m[1] ?? ''}${cause})`;
  }
  if ((m = /^(.+) eruption (-?\d+) — (.+)$/.exec(t))) return `${m[1]} patlaması, ${m[2]} · ${trPlace(m[3])}`;
  if ((m = /^(Landslide|Mudslide) — (.+)$/.exec(t))) return `${m[1] === 'Mudslide' ? 'Çamur akması' : 'Heyelan'} · ${trPlace(m[2])}`;
  if ((m = /^([^,:.]+) Volcano, ([^,.]+)$/.exec(t))) return `${m[1]} Yanardağı, ${trPlace(m[2])}`;
  if ((m = /^Iceberg (.+)$/.exec(t))) return `Buz dağı ${m[1]}`;
  return null;
}

const WORD: Record<string, string> = {
  Earthquake: 'Deprem', 'Questionable Earthquake': 'Şüpheli deprem', 'Earthquake and Landslide': 'Deprem ve heyelan', Volcano: 'Yanardağ', 'Volcano and Landslide': 'Yanardağ ve heyelan', 'Volcano and Earthquake': 'Yanardağ ve deprem', 'Volcano, Earthquake, and Landslide': 'Yanardağ, deprem ve heyelan', Landslide: 'Heyelan', Meteorological: 'Hava olayı', Explosion: 'Patlama', Unknown: 'Bilinmiyor',
  definite: 'kesin', probable: 'olası', questionable: 'şüpheli', 'very doubtful': 'çok şüpheli', nominal: 'normal', high: 'yüksek', low: 'düşük',
  Stratovolcano: 'Stratovolkan', 'Shield volcano': 'Kalkan yanardağ', Caldera: 'Kaldera', 'Lava dome': 'Lav domu', 'Complex volcano': 'Karmaşık yanardağ', 'Submarine volcano': 'Denizaltı yanardağı', 'Pyroclastic shield': 'Piroklastik kalkan', 'Fissure vent': 'Çatlak yanardağ', 'Lava cone': 'Lav konisi', 'Cinder cone': 'Kül konisi', 'Compound volcano': 'Bileşik yanardağ', 'Submarine volcanoes': 'Denizaltı yanardağları', 'Subglacial volcano': 'Buzul altı yanardağı', 'Mud volcano': 'Çamur volkanı', 'Tuff cone': 'Tüf konisi', 'Pumice cone': 'Sünger taşı konisi', 'Pyroclastic cone': 'Piroklastik koni', 'Crater rows': 'Krater sırası', Maar: 'Maar',
};
const LOWER = new Map(Object.entries(WORD).map(([k, v]) => [k.toLowerCase().replace(/,(?= and)/, ''), v]));
const word = (w: string) => LOWER.get(w.toLowerCase()) ?? w;
/** The sentences the catalogs' notes are made of. */
const NOTES: [RegExp, string | ((...m: string[]) => string)][] = [
  [/Instrumentally located by the USGS seismic network/, 'Yeri, USGS sismik ağının aletleriyle belirlendi'],
  [/PAGER alert level (\w+)/, (_a, c) => `PAGER uyarı düzeyi ${ALERT[c.toLowerCase()] ?? c}`],
  [/Seismological record, not a satellite observation\./, 'Sismoloji kaydıdır, uydu gözlemi değildir.'],
  [/Media-reported \(NASA GLC\); not satellite-confirmed\./, 'Basında bildirildi (NASA GLC); uyduyla doğrulanmadı.'],
  [/(\d+) satellite thermal detections? in a ([\d.]+) deg cell within the last (\d+) h \((.*)\); dominant confidence (\w+)\./, (_a, n, d, h, src, c) => `Son ${h} saatte ${d} derecelik hücrede ${n} ısıl uydu algılaması (${src}); baskın güven düzeyi ${word(c)}.`],
  [/Thermal anomalies include non-wildfire heat sources \(gas flares, volcanoes, industry\); this is a detection, not a confirmed wildfire\./, 'Isıl anomaliler orman yangını dışındaki ısı kaynaklarını da içerir (gaz bacaları, yanardağlar, sanayi); bu bir algılamadır, doğrulanmış bir orman yangını değildir.'],
  [/Cause: ([^.]+)\./, (_a, c) => `Neden: ${word(c)}.`],
  [/Validity: ([^.]+)\./, (_a, v) => `Geçerlilik: ${word(v)}.`],
  [/(\d+) runup observation\(s\)\./, '$1 dalga tırmanma gözlemi.'],
  [/Soloviev intensity (-?[\d.]+) Reported/, 'Soloviev şiddeti $1. Reported'],
  [/Reported tsunami \(NOAA NCEI historical database\); not satellite-confirmed\./, 'Bildirilen tsunami (NOAA NCEI tarihsel veri tabanı); uyduyla doğrulanmadı.'],
  [/Flood event (\S+) to (\S+); alert level (\w+); source (\w+)\./, (_a, a, b, c, src) => `Sel olayı ${a} – ${b}; uyarı düzeyi ${ALERT[c.toLowerCase()] ?? c}; kaynak ${src}.`],
  [/Centroid point of an alert-based record \(not the flooded extent\); not satellite-confirmed\./, 'Uyarı kaydının merkez noktasıdır (su altında kalan alan değildir); uyduyla doğrulanmadı.'],
  [/Type: ([^.]+)\./, (_a, k) => `Tür: ${word(k)}.`],
  [/Summit (-?[\d,]+) m\./, 'Zirve $1 m.'],
  [/Reported eruption \(NOAA NCEI \/ Smithsonian GVP record\); not satellite-confirmed\./, 'Bildirilen patlama (NOAA NCEI / Smithsonian GVP kaydı); uyduyla doğrulanmadı.'],
];
/** A catalog note in Turkish, or null when it is not one of theirs. Free text inside a note stays as written. */
export function trNote(t: string): string | null {
  if (!/not satellite-confirmed\.|not a satellite observation\.|not a confirmed wildfire\./.test(t)) return null;
  return NOTES.reduce((s, [re, to]) => s.replace(re, to as never), t);
}
