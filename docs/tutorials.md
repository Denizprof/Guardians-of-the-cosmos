# Tutorials: how they work

Four pieces teach the app. They share one motion system, one orbit that counts the steps and one set of diagrams.

| Piece | Code | What it does |
|---|---|---|
| Front page | `web/src/components/FrontPage.tsx`, `web/src/tutorial/Walkthrough.tsx` | The live globe is the first screen. Three ideas play once as they scroll into view, then the visitor can use them. The walkthrough shows a real picture of the app for every step; pressing the marked spot opens the next one. |
| Introduction | `web/src/components/Welcome.tsx`, `web/src/tutorial/scenes.tsx` | How radar sees, in five hands-on diagrams. |
| Tutorial | `web/src/components/Tutorial.tsx`, `web/src/tutorial/steps.ts` | Three chapters on the live app: a flood, the tools, and an earthquake measured in centimetres. |
| Hints, simulation guide | `web/src/components/Hint.tsx`, `web/src/components/sim/HelpScenes.tsx` | Notes over the map, and stories that play once. |

## Changing the tutorial

`steps.ts` is the whole script. A step has one idea (`text`), its single actions (`cues`), a `done` test on the app's
state, the line shown afterwards (`learned`) and a `camera` view. The card shows the last cue whose moment has come
and whose control is on the page, so it also follows a visitor who closes something. `keep` is the idea to take away,
shown on the last card of the chapter. Mark a new control in the app with `data-tut="..."`. Every sentence needs an
entry in `web/src/i18n/tr.ts`, with "siz".

- **Pace.** After a success the next step comes when there was time to read the line (`readingTime`). Working on in the
  app starts that clock again; the mouse on the card, a finger on it or a key stops it. With reduced motion only the
  Continue button goes on.
- **Services.** A step with `waits` is done when the answer is there. When a service does not answer, `learned` gets
  `failed` and must not claim a result.
- **Cleaning up.** `tidy` says what goes before a step begins: open lists, what the tools drew, or everything. Layers the
  visitor had on before the tutorial stay on.

## Motion rules

- Durations and curves come from the tokens in `web/src/styles.css`; `web/src/tutorial/motion.ts` holds the same values.
- Animate transform and opacity. The spotlight is one canvas that redraws only while something moves.
- Nothing loops for ever. With reduced motion nothing moves, and every picture shows its finished state.
- `web/tests/unit/motion.test.ts` checks these rules.

## Pictures

- `flood-*.webp` and `fringes.webp` in `web/public/intro` are real NISAR data, cut from `web/public/data/events`.
- Everything else there is an illustration, ray-traced with Blender from `design/tutorial-art`. To render again:
  `pip install bpy pillow numpy`, then `EARTH_MAP=<NASA Blue Marble> design/tutorial-art/run.sh`.
- The radar view of the valley is computed from the 3D scene with simple scattering rules. It is not a measurement.
- `web/public/front/en` and `web/public/front/tr` hold pictures of the running app, one per state. When the interface
  changes, take them again with `npm run dev` and `node tests/perf/walk-shots.mjs all` (in `web`; `en probe` takes one
  view). The script also measures where each marked control is and writes `web/src/tutorial/walkPictures.json`.
