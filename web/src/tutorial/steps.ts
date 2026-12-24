/**
 * The interactive tutorial as data: three chapters of four steps. A step teaches one idea. Its cues are the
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
  /** Given the state when the step would begin: is there anything left to do? If not, the step is passed over. */
  applies?: (start: TutorialSnapshot) => boolean;
  /** The camera shows what the text is about. */
  camera?: View | ((start: TutorialSnapshot) => View | null);
  /** Show the number the tool found with the success line. */
  result?: true;
  /** The map is all that matters now: the card moves over the side panel. */
  overPanel?: true;
  /** A place to point out on the globe while the step is on (not to be clicked). */
  mark?: Place;
  /** The gesture is shown once, on the globe or on the handle itself, before it is the visitor's turn. */
  demo?: 'turn' | 'wipe';
  /** The step before leaves a list or panel open that would be in the way: close it ('narrow': only where they do not
   *  fit side by side; 'all': the drawer and the map tools too). */
  tidy?: true | 'narrow' | 'all';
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

/** Nothing to compare or read until an investigation is open: the way there. */
const OPEN_ONE: Cue[] = [
  { say: 'Press Investigations', gesture: 'press', targets: [tut('investigations')] },
  { say: 'Choose Flood', gesture: 'pick', targets: [tut('type-flood')], light: '.inv-menu' },
  { say: 'Press NISAR radar investigation', gesture: 'press', targets: [tut('open-radar')] },
];
const MORE: Cue = { say: 'Press More tools', gesture: 'press', targets: [tut('more')] };
/** The control sits in the More tools drawer: first the button that opens it, then the control itself. */
const inDrawer = (id: string, name: string, on: When): Cue[] => [
  { ...MORE, when: (n, b) => !on(n, b) },
  { say: `Press ${name}`, gesture: 'press', targets: [tut(id)], when: (n, b) => !on(n, b) },
];

export const LIMPOPO: Place = { at: [33.05, -24.55], label: 'Limpopo River' };
const ISTANBUL: Place = { at: [28.98, 41.01], label: 'İstanbul' };
const ANKARA: Place = { at: [32.86, 39.93], label: 'Ankara' };
const IZMIR: Place = { at: [27.14, 38.42], label: 'İzmir' };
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
      },
      {
        id: 'wipe', title: 'Wipe from before to after',
        text: (n) => (isFlood(n) ? 'Left of the line is 5 January. Right of it is 17 January, during the flood.' : 'Left of the line is the earlier image. Right of it is the later one.'),
        cues: [...OPEN_ONE, { say: 'Drag the handle left and right', gesture: 'drag', targets: ['.swipe-handle .grip'], when: (n) => !!n.selectedId }],
        demo: 'wipe',
        // the investigation opens on everything NISAR recorded around it; the flood itself is close up
        camera: (s) => (isFlood(s) ? { center: [33.05, -24.6], zoom: 9.5, time: 2400 } : null),
        overPanel: true,
        done: (n, b) => !!n.selectedId && n.swipes > b.swipes,
        learned: (n) => (isFlood(n) ? 'Calm water sends the radar pulse away, so it looks dark. Most of the new dark area is flood water.' : 'What differs between the two sides changed between the two dates.'),
      },
      {
        id: 'level', title: 'Choose how deep to go',
        text: 'Every explanation comes in two versions: plain words, or the full science.',
        cues: [...OPEN_ONE, { say: 'Press Scientific', gesture: 'press', targets: [tut('level')], when: (n) => !!n.selectedId }],
        done: (n) => !!n.selectedId && n.level === 'scientific',
        applies: (s) => s.level !== 'scientific',
        learned: 'Press Simple whenever you want the plain words back.',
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
        done: (n, b) => n.flyNonce !== b.flyNonce,
        learned: 'Coordinates work too, for example 41.0, 29.0.',
      },
      {
        id: 'layers', title: 'Add satellite data',
        text: 'A layer lays one kind of measurement over the whole globe.',
        cues: [
          MORE,
          { say: 'Press Satellite layers', gesture: 'press', targets: [tut('layers')] },
          { say: 'Tick Vegetation greenness', gesture: 'pick', targets: [tut('layer-greenness')], light: '.layers-panel' },
        ],
        camera: { center: [18, 22], zoom: 2.1 },
        tidy: true,
        done: (n, b) => n.layersOn > b.layersOn,
        learned: 'The legend says what each colour means. The i button names the limits.',
      },
      {
        id: 'probe', title: 'Ask what NISAR recorded',
        text: 'NISAR returns to the same place every 12 days. The probe lists the images taken at one point.',
        cues: [...inDrawer('probe', 'Coverage probe', (n) => n.probing), { say: 'Click Ankara, or any place on land', gesture: 'map', place: ANKARA, when: (n) => n.probing }],
        camera: { center: [33.6, 39.1], zoom: 4.9 },
        tidy: true,
        done: (n, b) => n.probing && !!n.probeKey && n.probeKey !== b.probeKey,
        learned: 'Each entry is one real satellite pass, with its date.',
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
        tidy: true,
        done: used('measure'),
        result: true,
        learned: 'That is the shortest way, along the curve of the Earth.',
      },
    ],
  },
  {
    id: 'further',
    title: 'Go further',
    about: 'Weather, a mountain from the side, Türkiye, the assistant',
    idea: 'Look at the sky, inside a mountain, and under the ground.',
    opening: { center: [36, 38.6], zoom: 3.9, pitch: 20, time: 2600 },
    steps: [
      {
        id: 'weather', title: 'Check the weather',
        text: 'What is the sky doing in İzmir right now?',
        cues: [...inDrawer('tool-weather', 'Weather', inUse('weather')), { say: 'Click İzmir, or any other place', gesture: 'map', place: IZMIR, when: inUse('weather') }],
        camera: { center: [29.2, 38.9], zoom: 5.4 },
        done: used('weather'),
        result: true,
        learned: 'These are the conditions now, from the Open-Meteo weather service.',
      },
      {
        id: 'mountain', title: 'Cut a mountain open',
        text: 'Mount Ağrı is the highest mountain in Türkiye. See it from the side.',
        cues: [...inDrawer('tool-mountain', 'Mountain cut', inUse('mountain')), { say: 'Click the mountain', gesture: 'map', place: AGRI, when: inUse('mountain') }],
        camera: { center: [44.298, 39.62], zoom: 9.3, pitch: 58, bearing: -12, time: 3200 },
        done: used('mountain'),
        learned: 'The heights along a 30 km line. The colours show typical zones for each height.',
      },
      {
        id: 'turkey', title: 'Look under Türkiye',
        text: 'Boron, chromium, marble: the map can show where they are mined.',
        cues: [
          ...inDrawer('turkey', 'Türkiye', inUse('turkey')),
          { say: 'Choose Boron', gesture: 'pick', targets: [tut('mineral-boron')], light: '.trpanel', when: inUse('turkey') },
        ],
        camera: { center: [35.2, 38.9], zoom: 4.9 },
        done: used('turkey'),
        learned: 'The places are approximate, to the nearest town.',
      },
      {
        id: 'ask', title: 'Ask a question',
        text: 'The assistant answers from its own collection of sources and names them.',
        cues: [
          { say: 'Press Ask', gesture: 'press', targets: [tut('ask')] },
          { say: 'Pick an example, or type your own question', gesture: 'pick', targets: ['.asst-suggest', '.asst-form'], light: '.panel' },
        ],
        camera: { center: [32, 22], zoom: 2 },
        tidy: 'all',
        done: (n, b) => n.asked > b.asked,
        learned: 'When it has no source, it says so and does not guess.',
      },
    ],
  },
];
export const TUTORIAL_STEPS: TutorialStep[] = TUTORIAL_CHAPTERS.flatMap((c) => c.steps);

export const say = (t: string | ((n: TutorialSnapshot) => string), now: TutorialSnapshot): string => (typeof t === 'string' ? t : t(now));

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
