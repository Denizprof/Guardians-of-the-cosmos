# Redesign plan

From `docs/redesign-brief.md` and the code at 51966bf.

## 1. Texts that no longer match the app

- **Intro:** the SAR lens entry; "Every tool sits in the bar at the top"; Predictions and What if? are missing.
- **Front page:** the SAR lens entry; "Seven tools, all on the bar"; "pick one of the cards at the bottom of the
  globe" (those cards are gone).
- **Tutorial:** "pick one event" opens an activity panel, not an investigation, so the step never completes.
  Measure, Weather and Mountain cut count as done when the button is pressed, before the map is clicked.
- **Turkish:** texts say "İncelemeler", the button says "Etkinlikler"; the tutorial says "sen".

## 2. Motion inventory

| What | Now | Loops | Becomes |
|---|---|---|---|
| Buttons, fields | 140ms ease-out | no | dur-1 |
| Popover / panel / drawer | 160 / 180 / 160ms ease-out | no | dur-2 |
| Investigation strip, satellite fade | 220 / 200ms | no | dur-2 |
| Intro open | 250ms | no | radar sweep, dur-4 |
| Intro step / progress | 320 / 300ms | no | dur-3 |
| Satellite float | 6s, 7s | forever | twice |
| Swipe demo, handle | 7s | forever | twice |
| Intro pulse | 1.8s | forever | removed (unused) |
| Tutorial target | 1.4s | forever | three times |

## 3. Work, file by file

**Step 2.** `styles.css`: motion tokens, sweep, tokens for hard-coded colours (tour, tutorial, map tools, year
bar), `--display`. `index.html`: Saira Semi Condensed. New test `motion.test.ts`; keeps `styles-phone.test.ts`.

**Step 3.** `Tutorial.tsx`: chapters, picker, spotlight, placement, hidden targets, check mark. `App.tsx`: clean
start per chapter, richer tutorial state, drawer closes on phones when a map tool starts. `MapTools.tsx`: report
real use. `CategoryExplorer.tsx`: `data-tut`. `tr.ts`. Tests: `tutorial.test.tsx`, `tutorial.spec.ts`,
`a11y.spec.ts`.

**Step 4.** `Welcome.tsx`, `FrontPage.tsx`, `IntroPanel.tsx`, `Tutorial.tsx`, `tr.ts`; new screenshots in
`public/front` for changed tools. Tests: `welcome`, `front-page`, `i18n`, `intro.spec.ts`. Table:
`docs/redesign-strings.md`.

**End-to-end tests.** They expect English and the removed cards, so many already fail on the live version. A
baseline run separates old failures from new ones.
