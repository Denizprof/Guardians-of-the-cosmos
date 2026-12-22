# Redesign brief: tutorials, animations, GUI styles and texts

Written Dec 22, 2026 from a review of commit 51966bf (the version live on globalsar.earth), for Daniel's
request to fully redesign Global SAR's tutorials, animations, GUI styles and texts. Run the five steps at the
end in order, one after another.

Limits for the whole job:
- Work only on the branch `redesign/tutorial-motion` and commit there.
- Pushing to `main` publishes globalsar.earth through `.github/workflows/pages.yml`. Do not push to main,
  merge or deploy. Daniel decides when it goes live.
- If a step needs something only Daniel can give, finish what doesn't depend on it, then stop and say what
  is needed.
- At the end, give Daniel one short summary in Turkish: what changed, what was tested, screenshots, and what
  would go live if he merged the branch.

## What the review found

1. **The SAR lens is advertised but cannot be opened.** `Welcome.tsx` and `FrontPage.tsx` both describe a
   "SAR lens" button, but no button in `App.tsx` turns the lens on any more (`setLensOn` is only ever set to
   false). The steps below remove it from the texts; Daniel can ask later to bring the button back.
2. **The intro says "Every tool sits in the bar at the top of the screen."** No longer true: Filters,
   Satellite layers, Coverage probe, Inspect area, What if? and the map tools now live in More tools. The
   intro also never mentions Predictions or What if?.
3. **The tutorial is 13 steps in one run.** Good tours are 3-5 steps.
4. **Tutorial highlights can point at hidden buttons.** Measure, Weather, Mountain cut, Türkiye, Satellite
   layers and Coverage probe are inside More tools. If the visitor closes that drawer, the target disappears
   and the card gives no hint to reopen it.
5. **Turkish mixes "sen" and "siz".** The tutorial says "bas", "görürsün", "Aferin!", while the rest of the
   app says "arayın", "Başlayın", "görün".
6. **"Investigations" and "Activities" are both "Etkinlikler"** in `tr.ts` (lines 42 and 561).
7. **Hard-coded colours in the tour styles** (`#8fd0ff`, `#2c5a80`, `#c9b4ff`, `#5b4a8a`, `#e7e9ec`,
   `#0b1018`) break the stylesheet's own "only tokens" rule. The tour's evidence badges don't use the
   existing `--ev-*` tokens.
8. **Motion has no shared timing** (140ms, 160ms, 180ms, 220ms, 0.25s, 0.32s, 1.4s, 1.8s, 6s, 7s), and several
   animations loop forever (satellite float, swipe demo, tutorial pulse).

Keep what is good: reduced-motion support, focus handling in the tour and tutorial, the action-driven
tutorial, the SAR amber identity, the category colours, the observation / derived / interpretation labels.

## Design direction: "Radar console"

Keep the dark mission-control look from `docs/design-brief.md`. The globe stays the hero. Spend the boldness
in one place: a radar sweep in SAR amber that reveals the intro and the start of each tutorial chapter, once.
Everything else gets calmer, more consistent and quicker.

- **Type:** keep IBM Plex Mono for numbers, coordinates and labels. At most one display face with personality
  for headings, with full Turkish letters (İ ı Ş ş Ğ ğ Ç ç Ö ö Ü ü). No more than two families in total.
  Avoid the usual defaults (Inter, Roboto, Space Grotesk).
- **Colour:** SAR amber is the one accent for radar and for the tutorial. Category colours stay exactly as they
  are. No new accent colours.
- **Motion tokens:** `--dur-1: 120ms` (press, hover), `--dur-2: 200ms` (popovers, panels, drawer),
  `--dur-3: 320ms` (step changes), `--dur-4: 700ms` (the one radar-sweep reveal);
  `--ease-out: cubic-bezier(0.2, 0.8, 0.2, 1)`, `--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1)`.
  No animation loops forever.
- **Tutorial:** three chapters of four steps, a chapter picker, a spotlight around the control to press, the
  card next to that control on desktop and at the bottom on phones, a short check mark when a step is done.

## Step 1: plan (no code yet)

Read `web/src/styles.css`, `web/src/components/Welcome.tsx`, `FrontPage.tsx`, `Tutorial.tsx`, `IntroPanel.tsx`,
the tutorial and intro parts of `web/src/i18n/tr.ts`, and the tests that cover them
(`tests/unit/tutorial.test.tsx`, `welcome.test.tsx`, `front-page.test.tsx`, `tests/e2e/tutorial.spec.ts`,
`intro.spec.ts`). Then write `docs/redesign-plan.md` with:
1. Every text in the intro, front page and tutorial that no longer matches the app.
2. A motion inventory: every animation and transition with its duration, easing and whether it loops.
3. The plan for steps 2, 3 and 4, file by file, with the tests each one touches.

Change no code in this step. Keep the plan under 400 words, then go straight on to step 2.

## Step 2: style and motion system

Rebuild the visual and motion system in `web/src/styles.css`.

- Add the motion tokens above to `:root` and use them everywhere instead of the current mix of durations.
- Add one radar-sweep reveal in SAR amber when the intro opens and when a tutorial chapter starts (a
  conic-gradient sweep that passes once and uncovers the card). It plays once, never loops, and is CSS only.
- Everything else gets quieter: the tour satellite float, the before/after swipe demo and the tutorial target
  pulse play a few times and then stop. Motion that answers what the visitor did (opening a panel, finishing a
  step) stays and uses the tokens.
- Keep the existing `prefers-reduced-motion` rules: with reduced motion, nothing moves and everything is visible
  at once.
- Replace the hard-coded colours in the tour and tutorial styles with existing tokens; the tour's evidence
  badges must use the same `--ev-*` tokens as the app's badges.
- Add at most one display typeface for headings with full Turkish letters, loaded from Google Fonts next to IBM
  Plex in `index.html`. Say in the summary which face you picked and why. Do not change the category colours
  or `--sar`.

Make visuals look better.

When it builds and the tests pass, open the app in the browser, check the intro, the tutorial card and the More
tools drawer at desktop and phone sizes, with and without reduced motion, and take screenshots. Commit.

## Step 3: rebuild the tutorial

Redesign the interactive tutorial (`web/src/components/Tutorial.tsx` and its styles). Keep what works: it moves
on only when the visitor really does the step, it never blocks the app, every step can be skipped, focus moves
to the card for keyboard and screen-reader users.

1. Split the 13 steps into three chapters of four steps: Basics (move the globe, open an investigation, before
   and after, simple or scientific), Tools (find a place, satellite layers, coverage probe, measure), Extras
   (weather, mountain cut, Türkiye, ask the assistant). The first card lets the visitor pick a chapter or start
   from the beginning; the end of each chapter offers the next one or "Back to exploring". Show progress
   within the chapter.
2. Spotlight: dim the app around the control to press, with a soft cut-out around it, and place the card next
   to that control (with a small pointer) on desktop. On phones keep the card at the bottom. The dimmed layer
   must not catch clicks.
3. Hidden targets: when a step's control is inside More tools and the drawer is closed, highlight the More
   tools button and say "Open More tools first", then move the highlight to the real control.
4. When a step is done, show a short check mark using `--dur-3`, then go on.
5. Each step's text stays under 140 characters, starts with the action, and names the button exactly as it
   appears on screen.

Update `tests/unit/tutorial.test.tsx` and `tests/e2e/tutorial.spec.ts` for the new flow, and keep
`tests/e2e/a11y.spec.ts` passing.

Make visuals look better.

Run the unit tests, the tutorial e2e test and the build. Then do one chapter by hand in the browser at desktop
and phone sizes and take screenshots. Commit.

## Step 4: rewrite the texts (English and Turkish)

Rewrite the texts of the intro tour (`Welcome.tsx`), the front page (`FrontPage.tsx`), the About panel's tutorial
entry (`IntroPanel.tsx`) and the tutorial, in English and in the Turkish translations in `web/src/i18n/tr.ts`.

- Every sentence must be something the app does today. Remove the SAR lens from the intro and the front page.
  Replace "Every tool sits in the bar at the top of the screen" with where the tools really are (the top bar and
  More tools). Add Predictions and What if? where the tools are listed.
- Plain words for students and curious people, short sentences, one idea per sentence. Buttons start with a verb
  and say what happens.
- Turkish: use "siz" everywhere, as the rest of the app already does. Change every "sen" form in the tutorial
  (bas, görürsün, yaz, seç) and replace "Aferin!" with a respectful congratulation. Translate "Investigations" as
  "İncelemeler", not "Etkinlikler", which is already used for "Activities". Every changed Turkish string must
  read naturally to a native speaker; do not translate word for word.
- Keep the honest limits: not a live alert system, our own analysis and not official NASA products, the
  observation / derived measurement / interpretation labels.

Run `tests/unit/audit-i18n.test.ts`, `i18n.test.ts`, `welcome.test.tsx`, `front-page.test.tsx` and the e2e intro
and tutorial tests, then the build. Make a table of every changed string, old and new, in both languages. Commit.

## Step 5: final review

Review the whole redesign against `docs/redesign-plan.md`. Run all unit tests, the e2e tests and the build. Open
the app in the browser and go through the intro, the front page and all three tutorial chapters in English and
in Turkish, at desktop and phone sizes, with and without reduced motion. Fix anything broken or inconsistent.
Then give Daniel the Turkish summary described at the top, with screenshots and the string table, and say what
would go live if he merged the branch. Do not merge or push to main.
