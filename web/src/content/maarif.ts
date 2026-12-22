/**
 * Course links for each investigation type, organised along the Türkiye Yüzyılı Maarif Modeli (2024):
 * field skills, literacies and values, then where the topic sits in school and university study.
 * Topic links are general; exact learning-outcome codes are in MEB's published curricula (linked below).
 */
import type { Category } from '../types';

export type Bi = { en: string; tr: string };
export interface CourseLink { level: Bi; course: Bi; topic: Bi }
export interface MaarifActivity {
  question: Bi;
  skills: Bi[];
  literacies: Bi[];
  values: Bi[];
  courses: CourseLink[];
  /** Explore → question → reflect: short tasks the learner does on the map. */
  steps: Bi[];
}

const b = (en: string, tr: string): Bi => ({ en, tr });

const LIT = {
  data: b('Data literacy', 'Veri okuryazarlığı'),
  digital: b('Digital literacy', 'Dijital okuryazarlık'),
  visual: b('Visual literacy', 'Görsel okuryazarlık'),
  info: b('Information literacy', 'Bilgi okuryazarlığı'),
  sustain: b('Sustainability literacy', 'Sürdürülebilirlik okuryazarlığı'),
  citizen: b('Citizenship literacy', 'Vatandaşlık okuryazarlığı'),
};
const SKILL = {
  observe: b('Observing and classifying', 'Gözlem yapma ve sınıflandırma'),
  compare: b('Comparing and interpreting data', 'Karşılaştırma ve veri yorumlama'),
  inquiry: b('Scientific inquiry', 'Bilimsel sorgulama'),
  spatial: b('Spatial thinking (map and location)', 'Mekânsal düşünme (harita ve konum)'),
  critical: b('Critical thinking', 'Eleştirel düşünme'),
  problem: b('Problem solving', 'Problem çözme'),
};
const VAL = {
  respons: b('Responsibility', 'Sorumluluk'),
  nature: b('Care for nature', 'Doğa sevgisi ve çevre duyarlılığı'),
  solidarity: b('Solidarity and helpfulness', 'Yardımseverlik ve dayanışma'),
  honesty: b('Honesty (reporting only what the data shows)', 'Dürüstlük (yalnızca verinin gösterdiğini söylemek)'),
};

const UNI_RADAR: CourseLink = {
  level: b('University', 'Üniversite'),
  course: b('Geomatics / Electrical-Electronics / Aerospace Engineering', 'Harita (Geomatik), Elektrik-Elektronik, Uzay Mühendisliği'),
  topic: b('Remote sensing, radar (SAR) and interferometry', 'Uzaktan algılama, radar (SAR) ve interferometri'),
};
const HS_PHYSICS: CourseLink = {
  level: b('High school', 'Lise'),
  course: b('Physics', 'Fizik'),
  topic: b('Waves and electromagnetic waves (how radar "sees")', 'Dalgalar ve elektromanyetik dalgalar (radar nasıl görür)'),
};

export const MAARIF: Partial<Record<Category, MaarifActivity>> = {
  earthquake: {
    question: b('How far did the ground move, and where?', 'Yer ne kadar ve nerede hareket etti?'),
    skills: [SKILL.spatial, SKILL.compare, SKILL.inquiry],
    literacies: [LIT.data, LIT.visual, LIT.citizen],
    values: [VAL.solidarity, VAL.respons, VAL.honesty],
    courses: [
      { level: b('Middle school', 'Ortaokul'), course: b('Science', 'Fen Bilimleri'), topic: b('Earth’s structure and natural disasters', 'Yer kabuğu ve doğal afetler') },
      { level: b('High school', 'Lise'), course: b('Geography', 'Coğrafya'), topic: b('Plate movements, earthquakes, disaster awareness', 'Levha hareketleri, depremler, afet bilinci') },
      HS_PHYSICS,
      { level: b('University', 'Üniversite'), course: b('Geophysical / Geological Engineering', 'Jeofizik ve Jeoloji Mühendisliği'), topic: b('Seismology, faults, ground deformation', 'Sismoloji, faylar, yer deformasyonu') },
      { level: b('University', 'Üniversite'), course: b('Civil Engineering / Disaster Management', 'İnşaat Mühendisliği, Afet Yönetimi'), topic: b('Earthquake-resistant building, risk', 'Depreme dayanıklı yapı, risk') },
      UNI_RADAR,
    ],
    steps: [
      b('Find the largest earthquakes in the list and compare their magnitudes and dates.', 'Listedeki en büyük depremleri bulun; büyüklük ve tarihlerini karşılaştırın.'),
      b('Open the NISAR investigation and read the motion in centimetres on the swipe view.', 'NISAR incelemesini açın; kaydırmalı görünümde yer hareketini santimetre olarak okuyun.'),
      b('Reflect: which earthquakes in the list happened on the same plate boundary as Türkiye?', 'Düşünün: listedeki hangi depremler Türkiye ile aynı levha sınırında?'),
    ],
  },
  flood: {
    question: b('How much new water appeared, and what was covered?', 'Ne kadar yeni su oluştu, neler sular altında kaldı?'),
    skills: [SKILL.observe, SKILL.compare, SKILL.problem],
    literacies: [LIT.data, LIT.sustain, LIT.visual],
    values: [VAL.solidarity, VAL.nature, VAL.honesty],
    courses: [
      { level: b('Middle school', 'Ortaokul'), course: b('Science / Social Studies', 'Fen Bilimleri, Sosyal Bilgiler'), topic: b('The water cycle, disasters and our environment', 'Su döngüsü, afetler ve çevremiz') },
      { level: b('High school', 'Lise'), course: b('Geography', 'Coğrafya'), topic: b('Rivers, climate and floods; settlement and risk', 'Akarsular, iklim ve sel; yerleşme ve risk') },
      HS_PHYSICS,
      { level: b('University', 'Üniversite'), course: b('Civil (Hydraulics) / Environmental Engineering', 'İnşaat (Hidrolik), Çevre Mühendisliği'), topic: b('Hydrology, flood modelling', 'Hidroloji, taşkın modelleme') },
      { level: b('University', 'Üniversite'), course: b('Meteorological Engineering', 'Meteoroloji Mühendisliği'), topic: b('Heavy rain and forecasting', 'Aşırı yağış ve tahmin') },
      UNI_RADAR,
    ],
    steps: [
      b('Search the list for a country and count how many flood alerts it had.', 'Listede bir ülke arayın; kaç sel uyarısı olduğunu sayın.'),
      b('Open the NISAR investigation: dark radar areas are smooth water. Compare before and after.', 'NISAR incelemesini açın: radarda koyu alanlar düz su yüzeyidir. Öncesini ve sonrasını karşılaştırın.'),
      b('Reflect: which settlements near rivers on the map could face the same risk?', 'Düşünün: haritada akarsu kenarındaki hangi yerleşimler aynı riski taşıyabilir?'),
    ],
  },
  volcano: {
    question: b('How does a volcano change over months?', 'Bir yanardağ aylar içinde nasıl değişir?'),
    skills: [SKILL.observe, SKILL.inquiry, SKILL.critical],
    literacies: [LIT.data, LIT.visual, LIT.info],
    values: [VAL.respons, VAL.nature, VAL.honesty],
    courses: [
      { level: b('Middle school', 'Ortaokul'), course: b('Science', 'Fen Bilimleri'), topic: b('Earth’s layers and volcanoes', 'Yerin katmanları ve volkanlar') },
      { level: b('High school', 'Lise'), course: b('Geography', 'Coğrafya'), topic: b('Internal forces: volcanism, landforms', 'İç kuvvetler: volkanizma, yer şekilleri') },
      { level: b('High school', 'Lise'), course: b('Chemistry', 'Kimya'), topic: b('Gases and matter in eruptions', 'Patlamalardaki gazlar ve maddeler') },
      { level: b('University', 'Üniversite'), course: b('Geological Engineering', 'Jeoloji Mühendisliği'), topic: b('Volcanology, petrology', 'Volkanoloji, petroloji') },
      UNI_RADAR,
    ],
    steps: [
      b('Find eruptions in the list that caused deaths; note their countries.', 'Listede can kaybına yol açan patlamaları bulun; ülkelerini not edin.'),
      b('Open the time series and step through the dates: what changes around the summit?', 'Zaman serisini açın ve tarihlerde gezinin: zirve çevresinde ne değişiyor?'),
      b('Reflect: why is radar useful when ash clouds hide a volcano?', 'Düşünün: kül bulutu yanardağı gizlediğinde radar neden işe yarar?'),
    ],
  },
  wildfire: {
    question: b('How much tree cover did the fire take?', 'Yangın ne kadar ağaç örtüsünü yok etti?'),
    skills: [SKILL.observe, SKILL.compare, SKILL.problem],
    literacies: [LIT.sustain, LIT.data, LIT.visual],
    values: [VAL.nature, VAL.solidarity, VAL.respons],
    courses: [
      { level: b('Middle school', 'Ortaokul'), course: b('Science', 'Fen Bilimleri'), topic: b('Combustion, ecosystems', 'Yanma, ekosistemler') },
      { level: b('High school', 'Lise'), course: b('Geography', 'Coğrafya'), topic: b('Climate, vegetation, fire risk', 'İklim, bitki örtüsü, yangın riski') },
      { level: b('High school', 'Lise'), course: b('Biology / Chemistry', 'Biyoloji, Kimya'), topic: b('Ecosystem recovery; combustion reactions', 'Ekosistemin yenilenmesi; yanma tepkimeleri') },
      { level: b('University', 'Üniversite'), course: b('Forest Engineering', 'Orman Mühendisliği'), topic: b('Fire ecology and management', 'Yangın ekolojisi ve yönetimi') },
      UNI_RADAR,
    ],
    steps: [
      b('Search the list for active fires near a country you know.', 'Listede bildiğiniz bir ülkenin yakınındaki aktif yangınları arayın.'),
      b('Open the NISAR investigation: where did the HV signal drop?', 'NISAR incelemesini açın: HV sinyali nerede düştü?'),
      b('Reflect: why does L-band radar detect tree loss but not burnt grass?', 'Düşünün: L-band radar neden ağaç kaybını görür de yanmış otu görmez?'),
    ],
  },
};

export const MEB_CURRICULA = 'https://tymm.meb.gov.tr/';
