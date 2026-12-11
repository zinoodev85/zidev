---
name: artifact
description: Make an HTML page about a topic: presentation, questions page, status page or report with charts. Use for "/artifact", "make an artifact/presentation/report about …", "als Seite", "Fragen als HTML", "Statusseite", or any HTML page to show something. Not for PDFs or slide files.
---

# artifact

The user names a topic, not the content: "make an artifact about this". Find the content
yourself in the chat, the repo, the intents, tickets and MRs (`glab`). Ask only for what you
cannot find.

## 1. Pick the template

| Template | When |
| --- | --- |
| [presentation](templates/presentation.md) | A talk for an audience: a team update, an idea, a proposal, how something works, why it should change. Full-screen animated slides with hover, built from a starter deck. |
| [questions](templates/questions.md) | Open questions or decisions waiting for the user's answer. |
| [status](templates/status.md) | Work that goes on over many steps: one page that stays current, shows where things stand and what changed, and collects the open questions as they come up. |
| [report](templates/report.md) | Measured numbers: an analytics report, a benchmark, a cost or usage breakdown. Charts (bars, columns, lines, split) and sortable tables, built from the data a script wrote. |

Pick the one that fits without asking, and name it in one line ("Template: questions").
If the user names one, use it. If none fits, build with the look below and the simplest
form, and afterwards propose a new template for this kind of page.

Read the template's file and follow it. It says what to gather first and where to publish.

## 2. Build

Follow [look.md](look.md). One self-contained HTML file in the scratchpad.

## 3. Make it explain itself

The user reads the page without the chat in their head. Nothing on it may need the chat to
be understood.

- Open with the context: what this is about in a few steps, as a graphic, and the handful of
  words the page uses, each with one line of meaning.
- Never point at something by its id or short name alone (`CW4`, `FB3`, "the ten intents",
  "item 7"). Write out what it says. Quote an existing rule in full where it matters.
- Say things in the reader's words, not in the code's: "rule book", not "area file".
- Graphics before text: where two options, a flow or a before/after can be drawn, draw it.

## 4. Be honest

Mark made-up example values and invented names on the page as such (e.g. a small
"≈ estimate" or "example name" tag), and tell the user which numbers are estimates.

## 5. Check

Render with `render-page <file>` and look at the screenshots with the Read tool. Fix
overlaps, clipped text and uneven spacing before showing the user. `render-page`'s phone shot
can be clipped because headless Chrome will not go below about 500px; when it looks clipped,
check at a true 400px width with Playwright (`channel: "chrome"`). No console errors, every
button works.

## 6. Publish

With the `publish-artifact` skill (never a claude.ai Artifact), local or hosted as the template
says. A local page is published live: follow [live/live.md](live/live.md) instead of publishing
yourself. Then the user gets explanations on the page and can comment on any selected text,
answered by a Sonnet session that may also change the page's text. The answers are written
into the page itself. What the user says there that is work or a decision is passed on to
you: keep the waiter running and act on it like a chat message. Keep a live page current while the work goes on (see live.md).

Inside zidev (`ZIDEV_ID` set) add the link to the session: `zidev link URL "label"`.
Give the user the link.
