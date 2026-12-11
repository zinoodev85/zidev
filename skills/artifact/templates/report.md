# Template: report

Measured numbers made readable: an analytics report, a benchmark, a cost or usage breakdown,
"what the data says about X". Charts carry the numbers, sortable tables hold the detail.

Use it when the page is mostly data. A story that needs few numbers is a presentation;
ongoing work is a status page.

`report.html` next to this file is the page. Copy it and change only the content `<script>`
block (`report`). Keep its styles, the helper script above it and the renderer below it as
they are.

## First the data

- Get the numbers from a script or a query, never by hand, and keep the command: the page
  ends with a "Repeat it" section that says how to run it again.
- Put the raw result into the content block as `const data = …` (the JSON the script wrote)
  and build every number on the page from `data`. A re-run then only swaps the JSON.
  A small build step that pastes the JSON into the copy of the template is fine.
- When the report answers someone's claim, put their number next to yours in one table, in
  the detail.

## Form

Less is more. The reader wants to know what to do, and whether it is getting better.

- `report.titleHtml`: the finding that matters most, with its number and a butter `<mark>`
  ("Two changes would save <mark>44 %</mark> of our pipeline minutes").
  `report.pill`: the period the numbers describe ("Week of 30 Nov · 6 weeks measured").
- `report.sections`: one card each, `{ pill, title, lead, body }`. The `title` states the
  point as a full sentence with its number. One finding per section.
- Order:
  1. **What to do first**: a `ranked(...)` list of the changes, biggest effect first, each
     with its effect as a number, the period before next to it, and effort and status as
     `chip(...)`s.
  2. **Over time**: the same numbers per week and per day, in `tabs(...)` ("Weekly",
     "Daily"). Compare full weeks only; a half week misleads.
  3. **Is it getting better**: a few `tile(...)`s with `change` against the period before.
  4. **Detail**, closed: per-item tables, how it was measured, how to run it again, each in
     `more(...)`.
- Leave out what changes nothing for the reader. A number that answers someone else's claim
  goes into the detail, not the top.

## Helpers

Each returns HTML; join them with `+` in a section's `body`.

| Helper | Draws |
| --- | --- |
| `ranked({ items: [{ title, value, share, small, chips, color }] })` | The changes worth making, biggest first, with a bar for each one's share. |
| `chip(text, color)` | A small label: effort, status ("in review: MR !2867"). |
| `tiles(tile({ label, value, small, color, change }), …)` | The few headline numbers. At most four in a row. `change: { text, direction: "up"/"down"/"flat", verdict: "better"/"worse"/"same" }` shows the move against the period before; the verdict colours it, the arrow and words carry it. |
| `tabs({ items: [{ label, body }] })` | One view at a time, e.g. the same chart weekly and daily. |
| `more(title, body)` | Detail the reader opens on purpose. |
| `split({ parts: [{ label, value, color }], format })` | One whole cut into parts, with shares in its legend. |
| `bars({ rows: [{ label, value, color?, tip? }], format })` | Horizontal bars, one value per row, value at the tip. Good on a phone. |
| `columns({ categories, series: [{ name, values, color? }], format, stacked? })` | Columns over categories, series side by side, or `stacked: true` for parts of one total (minutes per week by cause). |
| `normalize: [{ label, by, byName, format? }, …]` on `columns` or `lines` | A "Total / <label> / …" switch above the chart; each option divides every value by its `by[index]` ("Per shop we handle", `by` = shops on master that week). Charts with the same labels switch together, so the weekly and daily tab stay in step. |
| `lines({ categories, series, format })` | Lines over an ordered axis (days, weeks), crosshair tooltip, value at each line's end. |
| `table({ columns: [{ key, label, type?: "number", format? }], rows, sort? })` | Sortable table: a click on a heading sorts, a second click turns the order. |
| `heading(text)`, `note(text)`, `estimate()` | A sub-heading in a card, a muted line, an "≈ estimate" tag. |

- Every chart gets a "Show as table" below it by itself, so no value hides behind colour or
  hover.
- `format` turns a value into text (`(v) => \`${v} min\``). Convert to the unit you show
  before charting (minutes, not seconds), so the axis ticks come out round.
- Colours: `violet`, `mint`, `peach`, `sky`, `butter`, `rose`. One colour per thing, the same
  in every chart on the page ("rebases" violet everywhere). Without a colour, series take
  them in that order. Status meanings (good, bad) are words or icons, never colour alone.
- One axis per chart. Two measures of different size are two charts.
- Hover shows each bar's and point's value; keyboard focus does the same.

## Honest numbers

- Say on the page what a number does not see ("only this project's jobs are visible, so it
  is a lower bound").
- A number that is guessed or derived from a guess gets `estimate()`.
- When your count disagrees with a claim, show both and say which way and why.

## Publishing

Hosted (`publish-artifact`, without `--local`), type `investigation`: a report is made to be
shared. Local only when it holds data that must not leave the machine.
