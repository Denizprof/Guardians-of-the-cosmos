/** General facts about Türkiye for the Explore Türkiye panel. Rounded, well-established figures, for learning. */
import { TURKEY_FACTS as BASIC } from './turkeyMinerals';

export const TURKEY_FACTS: [string, string][] = [
  ...BASIC,
  ["Capital", "Ankara"],
  ["Largest city", "İstanbul"],
  ["Population (2024)", "about 85.7 million"],
  ["Provinces", "81"],
  ["Land neighbours", "8 countries"],
  ["Seas", "Black Sea, Marmara, Aegean, Mediterranean"],
];

export const TURKEY_SECTIONS: { id: string; title: string; rows: [string, string][] }[] = [
  { id: "seven", title: "Seven regions", rows: [
    ["Marmara", "Industry, the two straits and the most people."],
    ["Aegean", "Olives, long coast and wide river valleys."],
    ["Mediterranean", "Taurus Mountains, greenhouses and hot summers."],
    ["Central Anatolia", "High, dry plateau and grain fields."],
    ["Black Sea", "The rainiest region: forests, tea and hazelnuts."],
    ["Eastern Anatolia", "The highest and coldest region."],
    ["Southeastern Anatolia", "Plains watered by the Euphrates and the Tigris."],
  ] },
  { id: "quakes", title: "Big earthquakes", rows: [
    ["1939 Erzincan", "Magnitude 7.8"],
    ["1999 İzmit", "Magnitude 7.6"],
    ["1999 Düzce", "Magnitude 7.2"],
    ["2011 Van", "Magnitude 7.1"],
    ["2020 Aegean Sea, off İzmir", "Magnitude 7.0"],
    ["2023 Kahramanmaraş", "Magnitudes 7.8 and 7.5 on the same day"],
  ] },
  { id: "volc", title: "Old volcanoes", rows: [
    ["Mount Ağrı", "5,137 m, the highest point"],
    ["Süphan", "4,058 m, next to Lake Van"],
    ["Erciyes", "3,917 m, above Kayseri"],
    ["Hasan", "3,268 m, near Cappadocia"],
    ["Nemrut (Bitlis)", "A huge crater with lakes inside"],
  ] },
  { id: "water", title: "Rivers and lakes", rows: [
    ["Kızılırmak", "The longest river inside the country"],
    ["Euphrates and Tigris", "Both rise in Türkiye and flow to the Persian Gulf"],
    ["Sakarya", "Flows north to the Black Sea"],
    ["Lake Tuz", "A shallow salt lake that shrinks in summer"],
    ["Lake Beyşehir", "The largest freshwater lake"],
  ] },
  { id: "radar", title: "What radar can watch here", rows: [
    ["Faults", "How far the ground moved in an earthquake"],
    ["Floods", "New water under clouds, for example on the Black Sea coast"],
    ["Konya plain", "Ground slowly sinking where groundwater is pumped"],
    ["Lakes", "Shorelines moving as water levels change"],
  ] },
];

export const MORE_PLACES: { name: string; lat: number; lon: number; zoom: number; note: string }[] = [
  { name: "Göbeklitepe", lat: 37.223, lon: 38.922, zoom: 15, note: "Stone circles built about 11,000 years ago." },
  { name: "Mount Nemrut (Adıyaman)", lat: 37.981, lon: 38.741, zoom: 14, note: "Giant stone heads on a summit." },
  { name: "Atatürk Dam", lat: 37.482, lon: 38.317, zoom: 11, note: "A very large reservoir on the Euphrates." },
  { name: "Lake Tuz", lat: 38.75, lon: 33.38, zoom: 8.5, note: "The salt surface looks very different wet and dry." },
  { name: "Erciyes", lat: 38.531, lon: 35.447, zoom: 11.5, note: "An old volcano with a ski area." },
  { name: "Nemrut crater (Bitlis)", lat: 38.65, lon: 42.23, zoom: 11.5, note: "Lakes inside a volcano." },
  { name: "İstanbul Strait", lat: 41.1, lon: 29.06, zoom: 11, note: "The narrow water between Europe and Asia." },
];
