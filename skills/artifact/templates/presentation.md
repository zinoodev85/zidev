# Template: presentation

A talk for an audience: a team update, an idea, a proposal, how something works, why it should
change. A deck of full-screen slides: each one strong animated graphic, very little text, big
numbers, and hover that explains.

**Start from [presentation.html](presentation.html).** It is a working deck with five example
slides: title, big numbers, a curve the mouse walks with a panel that follows, a hill climb,
and cards that play once on hover. Copy it, keep its head and its runtime, replace the slides.
Its look replaces [look.md](../look.md) for presentations.

## First the story

Study the material, then tell the user the story as 5-8 slide headlines. Wait for their OK,
then build. A 10-minute talk is about 8 slides.

## Form

- One file. Full-screen slides (`section.slide`, 100vh, scroll-snap). Arrow keys, space and page
  keys move a slide; F is full screen. No click-to-replay, no replay key: clicks belong to
  the controls on the slide.
- Each slide: a kicker (`05 BREAKTHROUGHS ——`, mono, spaced capitals), one serif headline that
  states the point as a full sentence with the key words in *italic*, at most one short
  sub-line, then ONE graphic in `.stage`.
- About 15 words outside the graphic at most. If it needs more, redraw the graphic.
- Numbers big (`.big`, 64-130px, weight 800) right where they belong (a camp, a bar, a panel).
  Big numbers count up when the slide enters (`data-count`, `data-dec`, `data-suffix`).
- A fixed bottom HUD: the talk's name on the left, `03 / 08` on the right, a thin progress line.
- Order: the pain, the idea, how it works, what it reached, what comes next.

## Look

- **Background:** warm paper `#f7f5f0` with a fixed backdrop: a 64px hairline grid that fades
  out towards the edges, and three big blurred colour fields (blur 140px). The fields stay in
  place; each slide gives them its own colours and strengths (`SCENES`), and they cross-fade in
  1.6s as the talk moves on. Kept faint (strength × 0.45): the backdrop is felt, not seen.
- **Type:** headlines in Instrument Serif (400, line-height 1); body in Inter Tight; kickers,
  axis labels, notes and tags in JetBrains Mono.
- **Ink:** `#1c1b29`, muted `#5f5d72`, faint `#a19fb2`. Hairlines `rgba(28,27,41,.09)`.
- **Cards:** white, radius 28px, hairline border, very soft shadow. Pills radius 99px.
- **One colour per entity, the same on every slide:** e.g. blue `#257de0` for the model or the
  thing we build, aqua `#00a888` for the good side, red `#ec4647` for the bad side. A soft
  variant of each for fills. Text stays in the ink colours; colour sits on marks.
- **Zones** (block / check / fine) are red / yellow / green: `#ec4647`, `#e8a317`, `#00a888`,
  with soft pills `#fde4e4`, `#fdf1d4`, `#d8f3ec`. Not too much contrast: fills at about 0.1
  at rest, about 0.26 for the zone that is active.
- Every made-up value or example is tagged as such (`example`, `≈`).

## Motion

- Every element with class `a` builds up in order when its slide enters, and again on every
  re-entry. Per element: `--k` the keyframe (`rise`, `fade`, `pop`, `draw`, …), `--d` the
  delay, `--t` the duration. Lines draw themselves (`class="a draw"`, `pathLength="1"`).
- The build order tells the story: the frame first, then the path, then each step with its
  number.
- Loops only for "a system that is running" (a pipeline with dots streaming through it) and for
  a small rhythm loop that lights its steps in turn. Everything that explains plays once.
- `prefers-reduced-motion` and print show every slide fully built.

## Interactivity: hover explains

- **Hover a mark:** every mark with `data-tip` gets the one shared tooltip (dark, rounded).
  Details go there, not on the slide.
- **The mouse walks a chart:** a transparent hit rect over a curve; the mouse picks a point, a
  marker sits on the curve, and a panel beside it shows what that point means (the number, a
  grid of 100, the zone). Leaving goes back to a default point.
- **Hover a column, the panel follows:** e.g. a month; the side panel shows that month's
  numbers in the chart's colours. Leaving shows the whole.
- **A mockup that follows the chart:** a realistic UI (e.g. a payment page with its methods
  stacked) changes state with the zone under the mouse.
- **Hover plays an example once,** then it rests on its last frame; leaving shows the finished
  state. Never loop it. SVG/SMIL: `repeatCount="1" fill="freeze"`, plus `pauseAnimations()`
  and `setCurrentTime()` on enter and leave. JS: timers that are cleared on leave.
- **Stage buttons** switch one diagram between its stages (e.g. Data import / Prompting /
  Hill climbing). **Example buttons** run a made-up case through the real thing (e.g. a made-up
  order through the model's real decision trees).

## Charts that worked

- **Hill climb:** one mountain, one trail. Camps are the kept steps, each with a flag, its big
  number and its name under it; the summit flag is red. The trail climbs in terraces (flat at a
  camp, steep between) and never goes down; camp heights are uneven like a real slope, the
  numbers carry the size. Ideas that did not help are side trails that run down and fade, with
  a small grey flag; show only the kind the talk is about. Under it a small loop of the method
  (idea → test → keep if it wins → next). Never two hikes: one climb.
- **Curve with zones:** the area under the curve split into the soft zone colours, dashed lines
  with pill labels at the borders, zone names under the axis in their colour.
- **Grid of 100:** "what this means for 100 orders": coloured cells, a ring on the flagged ones.
- **Pipeline:** boxes and people, dots streaming along the paths (`animateMotion`), a filter
  that holds some dots back and lets the rest through.
- **Real models drawn for real:** e.g. the actual trees of a model, with a ball that runs the
  path an example takes.
- **Two sides stacked:** person above, bot below (or before / after), in the same visual
  language, each with its own event log, each event type its own colour.

## Numbers

- Never show the same rounded number several times for different things: add a decimal.
- A chart must not suggest what did not happen (adding signals is not "going down the hill").
  Numbers measured differently do not share one axis.
- Keep it simple: one number per point, no footnotes the audience has to decode.

## Build and check

- Data as constants at the top of the script; one `build…()` function per slide; helpers
  `el({ tag, parent, attrs })` and `text({ parent, content, attrs })`.
- Syntax check: pull the `<script>` blocks into one file and run `node --check`.
- Screenshot mode: `<html data-shot="N">` shows slide N alone, fully built. Copy the page per
  slide with that attribute, run `render-page` on each, put the shots in one montage and look.
  To check a hover state, inject a small script before `</body>` that dispatches the events or
  sets the state.
- When the user is unsure about a slide, build 2-3 versions on a separate options page
  (labelled 2A / 2B / 2C) and let them pick.

## Publishing

Hosted (`publish-artifact`, without `--local`): a presentation is made to be shown to others.
Type `explainer`, or `decision` when it asks for one. Republish to the same id after every
change, so the link stays the same. If the user asks for it, add the go~feedback widget so
people can comment on the page; ask which tool access it gets.
