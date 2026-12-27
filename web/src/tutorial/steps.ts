/**
 * The interactive tutorial as data: three chapters of four or five steps. A step teaches one idea. Its cues are the
 * single actions that lead there ("Press More tools", "Press Measure", "Click İstanbul"): the card shows the
 * cue that fits what is on the screen now, and the spotlight or the beacon on the globe shows where.
 */
import type { View } from './camera';

/** What the tutorial can see of the app: just enough to tell whether the visitor did what a step asks. */
export interface TutorialState {
  selectedId: string | null;
  mode: string;
  level: string;
  /** satellite layers switched on */
  layersOn: number;
  /** the coverage probe is on and waits for a click on the globe */
  probing: boolean;
  /** the point the panel shows coverage for ("lon,lat"), or null */
  probeKey: string | null;
  /** changes each time a place search moves the map */
  flyNonce: number;
  /** how often the visitor dragged the before/after handle a real distance */
  swipes: number;
  /** how often a question was sent to the assistant */
  asked: number;
  /** the map tool in use now ('' = none): measure, weather, mountain, turkey… */
  activeTool: string;
  /** points set with the measuring tool */
  toolPoints: number;
  /** how often each map tool was really used (a distance measured, a place clicked), not just switched on */
  toolUses: Record<string, number>;
  /** the result of what the visitor just did is still loading */
  busy: boolean;
  /** the number a map tool found, ready to show ("349.6 km", "16 °C"), or '' */
  result: string;
  /** the service behind the tool did not answer: nothing may be claimed about its result */
  failed: boolean;
}
/** The app state plus what the tutorial watches itself: how often the visitor turned or zoomed the globe. */
export type TutorialSnapshot = TutorialState & { globeMoved: number };
type When = (now: TutorialSnapshot, base: TutorialSnapshot) => boolean;

export type Gesture = 'press' | 'pick' | 'drag' | 'type' | 'map';
export interface Place {
  at: [number, number];
  label: string;
}
export interface Cue {
  /** One action, with the control named exactly as on screen. */
  say: string;
  gesture: Gesture;
  /** The control, most specific selector first; without one on the page the cue does not apply. */
  targets?: string[];
  /** Leave this open list or panel lit too. */
  light?: string;
  /** Where on the globe to click. A suggestion: every place counts. */
  place?: Place;
  when?: When;
  /** The camera moves when this cue comes up (not on the first cue: the step has its own). */
  camera?: View;
}
export interface TutorialStep {
  id: string;
  title: string;
  /** The idea, in one or two short sentences. */
  text: string | ((now: TutorialSnapshot) => string);
  /** In order; the last one that applies is shown. */
  cues: Cue[];
  /** `now` against `base`, the snapshot taken when the step began: only what the visitor does during the step counts. */
  done: When;
  /** What the visitor has just seen: the success line. */
  learned: string | ((now: TutorialSnapshot) => string);
  /** The idea to take away, on the last card of the chapter. */
  keep: string;
  /** The result comes from a service: the step is done when the answer is there (or did not come). */
  waits?: true;
  /** Given the state when the step would begin: is there anything left to do? If not, the step is passed over. */
  applies?: (start: TutorialSnapshot) => boolean;
  /** The camera shows what the text is about. */
  camera?: View | ((start: TutorialSnapshot) => View | null);
  /** Show the number the tool found with the success line. */
  result?: true;
  /** The map is all that matters now: the card moves over the side panel, and on a phone the sheet goes down. */
  overPanel?: true;
  /** The globe shows the result next to the open list: the card stays at the far side. */
  aside?: true;
  /** A place to point out on the globe while the step is on (not to be clicked). */
  mark?: Place;
  /** The gesture is shown once, on the globe or on the handle itself, before it is the visitor's turn. */
  demo?: 'turn' | 'wipe';
  /** Phones: when the step is done the open lists go, because the result is on the globe under them. */
  bare?: true;
  /** When the step is done, new water appears in blue on the real flood image. */
  reveal?: 'water';
  /** What the step before left behind and must go first. 'lists': an open list or side panel. 'results': also what the
   *  map tools drew, the coverage list and the layers switched on during the tutorial. 'all': everything. */
  tidy?: 'lists' | 'results' | 'all';
}
export interface TutorialChapter {
  id: string;
  title: string;
  about: string;
  /** The one line of the opening. */
  idea: string;
  opening: View;
  steps: TutorialStep[];
}

const tut = (id: string) => `[data-tut="${id}"]`;
const used = (tool: string): When => (n, b) => (n.toolUses[tool] ?? 0) > (b.toolUses[tool] ?? 0);
const inUse = (tool: string): When => (n) => n.activeTool === tool;
const isFlood = (n: TutorialSnapshot) => !!n.selectedId?.includes('flood');
const isQuake = (n: TutorialSnapshot) => !!n.selectedId?.includes('venezuela');

/** Nothing to compare or read until an investigation is open: the way there. */
const open = (type: string, name: string): Cue[] => [
  { say: 'Press Investigations', gesture: 'press', targets: [tut('investigations')] },
  { say: `Choose ${name}`, gesture: 'pick', targets: [tut(`type-${type}`)], light: '.inv-menu' },
  { say: 'Press NISAR radar investigation', gesture: 'press', targets: [tut('open-radar')] },
];
const OPEN_ONE = open('flood', 'Flood');
const MORE: Cue = { say: 'Press More tools', gesture: 'press', targets: [tut('more')] };
/** The control sits in the More tools drawer: first the button that opens it, then the control itself. */
const inDrawer = (id: string, name: string, on: When): Cue[] => [
  { ...MORE, when: (n, b) => !on(n, b) },
  { say: `Press ${name}`, gesture: 'press', targets: [tut(id)], when: (n, b) => !on(n, b) },
];

export const LIMPOPO: Place = { at: [33.05, -24.55], label: 'Limpopo River' };
const ISTANBUL: Place = { at: [28.98, 41.01], label: 'İstanbul' };
const ANKARA: Place = { at: [32.86, 39.93], label: 'Ankara' };
const ETNA: Place = { at: [14.99, 37.75], label: 'Mount Etna' };
const IZMIR: Place = { at: [27.14, 38.42], label: 'İzmir' };
const VENEZUELA: Place = { at: [-67.96, 10.45], label: 'Venezuela' };
const AGRI: Place = { at: [44.298, 39.702], label: 'Mount Ağrı' };

export const TUTORIAL_CHAPTERS: TutorialChapter[] = [
  {
    id: 'change',
    title: 'See a change',
    about: 'Open a real flood and wipe between before and after',
    idea: 'One river. Two radar images, 12 days apart.',
    opening: { center: [14, 14], zoom: 2, time: 2600 },
    steps: [
      {
        id: 'globe', title: 'Turn the Earth',
        text: 'This globe is your map. Every place on it is one drag away.',
        cues: [{ say: 'Drag the globe', gesture: 'drag' }],
        demo: 'turn',
        done: (n, b) => n.globeMoved > b.globeMoved,
        learned: 'You can also scroll or pinch to move closer.',
        keep: 'Drag to turn, scroll or pinch to move closer.',
      },
      {
        id: 'investigation', title: 'Open a real flood',
        text: 'In January 2026 the Limpopo River in Mozambique flooded. NISAR passed over it before and after.',
        cues: OPEN_ONE,
        camera: { center: [30, -14], zoom: 2.35 },
        mark: LIMPOPO,
        done: (n) => !!n.selectedId,
        applies: (s) => !s.selectedId,
        learned: (n) => (isFlood(n) ? 'Two radar images of the same place: 5 January and 17 January.' : 'Radar images of the same place, from different dates.'),
        keep: 'Every investigation compares radar images from before and after.',
      },
      {
        id: 'wipe', title: 'Wipe from before to after',
        text: (n) => (isFlood(n) ? 'Left of the line is 5 January. Right of it is 17 January, during the flood.' : 'Left of the line is the earlier image. Right of it is the later one.'),
        cues: [...OPEN_ONE, { say: 'Drag the handle left and right', gesture: 'drag', targets: ['.swipe-handle .grip'], when: (n) => !!n.selectedId }],
        demo: 'wipe',
        // the investigation opens on everything NISAR recorded around it; the flood itself is close up
        camera: (s) => (isFlood(s) ? { center: [33.05, -24.6], zoom: 9.5, fit: [32.749, -24.85, 33.351, -24.35], time: 2400 } : null),
        overPanel: true,
        done: (n, b) => !!n.selectedId && n.swipes > b.swipes,
        reveal: 'water',
        learned: (n) => (isFlood(n) ? 'Calm water sends the radar pulse away, so it looks dark. Bright blue marks the new water our team counted.' : 'What differs between the two sides changed between the two dates.'),
        keep: 'Calm water looks dark. New dark areas can mean a flood.',
      },
      {
        id: 'level', title: 'Choose how deep to go',
        text: 'Every explanation comes in two versions: plain words, or the full science.',
        cues: [...OPEN_ONE, { say: 'Press Scientific', gesture: 'press', targets: [tut('level')], when: (n) => !!n.selectedId }],
        done: (n) => !!n.selectedId && n.level === 'scientific',
        applies: (s) => s.level !== 'scientific',
        learned: 'Same image, two explanations. Scientific adds the numbers, the method and its limits.',
        keep: 'Simple gives you the story, Scientific the method and its limits.',
      },
    ],
  },
  {
    id: 'tools',
    title: 'Use the tools',
    about: 'Fly to a place, add satellite data, ask what NISAR recorded',
    idea: 'Pick a place. See what satellites know about it.',
    opening: { center: [30, 34], zoom: 2.5, time: 2600 },
    steps: [
      {
        id: 'search', title: 'Fly to a place',
        text: 'Type a name and the globe takes you there.',
        cues: [
          { say: 'Type a place, for example Ankara', gesture: 'type', targets: [tut('search')] },
          { say: 'Choose a result', gesture: 'pick', targets: ['.search-results button'], light: '.search-results' },
        ],
        waits: true,
        done: (n, b) => n.flyNonce !== b.flyNonce,
        learned: (n) => (n.failed ? 'You are there. The data archive does not answer right now.' : 'You are there. The side panel lists what NISAR recorded at this place.'),
        keep: 'Search takes place names and coordinates such as 41.0, 29.0.',
      },
      {
        id: 'layers', title: 'Add satellite data',
        text: 'A layer lays one kind of measurement over the whole globe.',
        cues: [
          MORE,
          { say: 'Press Satellite layers', gesture: 'press', targets: [tut('layers')] },
          { say: 'Tick Vegetation greenness', gesture: 'pick', targets: [tut('layer-greenness')], light: '.layers-panel' },
        ],
        camera: { center: [18, 14], zoom: 2.35, shift: 0.08 },
        tidy: 'lists',
        aside: true,
        bare: true,
        done: (n, b) => n.layersOn > b.layersOn,
        learned: 'Green means plants, pale means bare ground. The legend says what each colour means.',
        keep: 'A layer is one kind of measurement. Its legend explains the colours.',
      },
      {
        id: 'probe', title: 'Ask what NISAR recorded',
        text: 'NISAR returns to the same place every 12 days. The probe lists the images taken at one point.',
        cues: [...inDrawer('probe', 'Coverage probe', (n) => n.probing), { say: 'Click Mount Etna, or any place on land', gesture: 'map', place: ETNA, when: (n) => n.probing }],
        camera: { center: [16.4, 38.4], zoom: 5.1 },
        tidy: 'results',
        waits: true,
        done: (n, b) => n.probing && !!n.probeKey && n.probeKey !== b.probeKey,
        learned: (n) => (n.failed ? 'The data archive does not answer right now. Try the probe again later.' : 'Each entry comes from a real satellite pass over this point, with its date.'),
        keep: 'NISAR comes back every 12 days. The probe shows when.',
      },
      {
        id: 'measure', title: 'Measure a distance',
        text: 'How far is it from İstanbul to Ankara in a straight line?',
        cues: [
          ...inDrawer('tool-measure', 'Measure', inUse('measure')),
          { say: 'Click İstanbul', gesture: 'map', place: ISTANBUL, when: inUse('measure') },
          { say: 'Now click Ankara', gesture: 'map', place: ANKARA, when: (n) => n.activeTool === 'measure' && n.toolPoints === 1 },
        ],
        camera: { center: [31.2, 40.2], zoom: 5.7 },
        tidy: 'results',
        done: used('measure'),
        result: true,
        learned: 'That is the shortest way, along the curve of the Earth.',
        keep: 'Two clicks give the distance along the curve of the Earth.',
      },
    ],
  },
  {
    id: 'further',
    title: 'Go further',
    about: 'Weather, a mountain from the side, Türkiye, and ground that moved',
    idea: 'The sky, a mountain from the side, and ground that moved.',
    opening: { center: [36, 38.6], zoom: 3.9, pitch: 20, time: 2600 },
    steps: [
      {
        id: 'weather', title: 'Check the weather',
        text: 'What is the sky doing in İzmir right now?',
        cues: [...inDrawer('tool-weather', 'Weather', inUse('weather')), { say: 'Click İzmir, or any other place', gesture: 'map', place: IZMIR, when: inUse('weather') }],
        camera: { center: [29.2, 38.9], zoom: 5.4 },
        waits: true,
        done: used('weather'),
        result: true,
        learned: (n) => (n.failed ? 'The weather service does not answer right now. Try again later.' : 'These are the conditions now, from the Open-Meteo weather service.'),
        keep: 'Weather shows the conditions now at any place you click.',
      },
      {
        id: 'mountain', title: 'See a mountain from the side',
        text: 'Mount Ağrı is the highest mountain in Türkiye. The tool draws its outline.',
        cues: [...inDrawer('tool-mountain', 'Mountain cut', inUse('mountain')), { say: 'Click the mountain', gesture: 'map', place: AGRI, when: inUse('mountain') }],
        camera: { center: [44.298, 39.66], zoom: 10.3, pitch: 58, bearing: -12, time: 3200 },
        tidy: 'results',
        waits: true,
        done: used('mountain'),
        learned: (n) => (n.failed ? 'The height service does not answer right now. Try again later.' : 'The ground heights along a 30 km line. The colours along the surface show what usually grows at each height.'),
        keep: 'Higher is colder, so plants give way to rock and snow.',
      },
      {
        id: 'turkey', title: 'Find what Türkiye mines',
        text: 'Boron, chromium, marble: the map can show where they are mined.',
        cues: [
          ...inDrawer('turkey', 'Türkiye', inUse('turkey')),
          { say: 'Choose Boron', gesture: 'pick', targets: [tut('mineral-boron')], light: '.trpanel', when: inUse('turkey') },
        ],
        camera: { center: [35.2, 38.9], zoom: 4.9 },
        tidy: 'results',
        aside: true,
        done: used('turkey'),
        learned: 'The places are approximate, to the nearest town.',
        keep: 'The Türkiye panel maps its mines, to the nearest town.',
      },
      {
        id: 'ask', title: 'Ask a question',
        text: 'The assistant looks for the answer in its own collection of sources and names them.',
        cues: [
          { say: 'Press Ask', gesture: 'press', targets: [tut('ask')] },
          { say: 'Pick an example, or type your own question', gesture: 'pick', targets: ['.asst-suggest', '.asst-form'], light: '.panel' },
        ],
        camera: { center: [32, 22], zoom: 2 },
        tidy: 'all',
        done: (n, b) => n.asked > b.asked,
        learned: 'Look under the answer: the assistant lists its sources there.',
        keep: 'Ask anything about radar or the app, then check its sources.',
      },
      {
        id: 'motion', title: 'Measure an earthquake',
        text: (n) => (isQuake(n) ? 'Left: 12 quiet days. Right: 12 days with the earthquakes. Blue ground moved away from the satellite.' : 'On 24 June 2026 two strong earthquakes hit Venezuela. NISAR passed over 12 hours later.'),
        cues: [
          ...open('earthquake', 'Earthquake'),
          { say: 'Drag the handle left and right', gesture: 'drag', targets: ['.swipe-handle .grip'], when: (n) => !!n.selectedId, camera: { center: [-67.96, 10.3], zoom: 8.35, fit: [-69.2, 9.742, -66.718, 10.859], time: 2600 } },
        ],
        camera: { center: [-50, 14], zoom: 2.2, time: 2600 },
        mark: VENEZUELA,
        tidy: 'all',
        overPanel: true,
        done: (n, b) => !!n.selectedId && n.swipes > b.swipes,
        learned: (n) => (isQuake(n) ? 'The deepest blue moved up to about 45 cm. Radar measured that from space, to within a few centimetres.' : 'What differs between the two sides changed between the two dates.'),
        keep: 'Radar can measure ground motion from space, to within a few centimetres.',
      },
    ],
  },
];
export const TUTORIAL_STEPS: TutorialStep[] = TUTORIAL_CHAPTERS.flatMap((c) => c.steps);

export const say = (t: string | ((n: TutorialSnapshot) => string), now: TutorialSnapshot): string => (typeof t === 'string' ? t : t(now));

/** On a touch screen a finger taps: "Click İzmir" becomes "Tap İzmir". */
export const forTouch = (cue: string): string => cue.replace(/^Click /, 'Tap ').replace(/^Now click /, 'Now tap ');

/** The cue for what is on the screen now: the last one whose moment has come and whose control is there. */
export function cueFor(step: TutorialStep, now: TutorialSnapshot, base: TutorialSnapshot, find: (selectors: string[]) => Element | null): { cue: Cue; index: number; el: Element | null } {
  for (let i = step.cues.length - 1; i > 0; i--) {
    const cue = step.cues[i];
    if (cue.when && !cue.when(now, base)) continue;
    const el = cue.targets ? find(cue.targets) : null;
    if (cue.targets && !el) continue;
    return { cue, index: i, el };
  }
  const cue = step.cues[0];
  return { cue, index: 0, el: cue.targets ? find(cue.targets) : null };
}

/** Time to read a success line and to look at what it talks about, ms. */
export const readingTime = (text: string): number => Math.max(5000, Math.min(12_000, 3000 + 340 * text.trim().split(/\s+/).length));
