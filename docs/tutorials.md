# Tutorials: how they work

Four pieces teach the app. They share one motion system, one orbit that counts the steps and one set of diagrams.

| Piece | Code | What it does |
|---|---|---|
| Front page | `web/src/components/FrontPage.tsx`, `web/src/tutorial/Walkthrough.tsx` | The live globe is the first screen. Three ideas play once as they scroll into view. The walkthrough moves over real screenshots; pressing the marked spot goes on. |
| Introduction | `web/src/components/Welcome.tsx`, `web/src/tutorial/scenes.tsx` | How radar sees, in five hands-on diagrams. |
| Tutorial | `web/src/components/Tutorial.tsx`, `web/src/tutorial/steps.ts` | Three chapters of four steps on the live app. |
| Hints, simulation guide | `web/src/components/Hint.tsx`, `web/src/components/sim/HelpScenes.tsx` | Notes over the map, and stories that play once. |

## Changing the tutorial

`steps.ts` is the whole script. A step has one idea (`text`), its single actions (`cues`), a `done` test on the app's
state, the line shown afterwards (`learned`) and a `camera` view. The card shows the last cue whose moment has come
and whose control is on the page, so it also follows a visitor who closes something. Mark a new control in the app
with `data-tut="..."`. Every sentence needs an entry in `web/src/i18n/tr.ts`, with "siz".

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
- `web/public/front` holds screenshots of the running app (1200 x 750). When one changes, update its boxes in `Walkthrough.tsx`.
