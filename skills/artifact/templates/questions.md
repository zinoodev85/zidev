# Template: questions

A wall of open questions, turned into a page where the user answers them: pick an option,
write an answer or a suggestion, or put a question off. Then one button copies all answers
for the chat.

`questions.html` next to this file is the page. Copy it and change only the content `<script>`
block (`page` and `questions`). Keep its styles, the helper script above it and the script
below it as they are.

## Content

- Gather the questions yourself: the open items of this chat, the decisions the task is waiting
  on. Leave out what you can find out yourself.
- Numbers continue the chat's numbering (1 to 50, wrapping), so `5b` on the page means the same
  as `5b` in the chat.
- Group them by topic (`group`), with a group name that says what kind of question it is
  ("Rules you already decided", "Where new rules clash with old ones"). Questions that block
  other work come first.
- `page.language`: `"de"` or `"en"`, the language of the chat. It sets the page's fixed labels.
- `page.intro`: the context, before any question. Two blocks (`<section class="intro">`):
  1. The idea in three or four steps, as coloured `steps(step(...))`, one colour per actor.
  2. The words the questions use, as `word(name, meaning)`, at most about six.

Every question must be answerable by someone who has forgotten the chat:

- `title`: the question itself in plain words, at most about 12 words. No ids, no short names.
- `context`: one or two short lines: what the situation is and why the choice exists.
- `figure`: almost always. A `<div class="fig">` built from the helpers:
  - `lanes(lane(title, body), …)`: the options side by side, each as a small flow or mockup.
  - `flow(node(colour, title, small), arrow, …)`: who does what, in order.
  - `rule(title, text)`: a rule or line that would be written, in full.
  - `today(where, title, text)`: an existing rule the question touches, quoted in full.
  - `<span class="tog">`: a toggle mockup; `row(name, what)`: one line of a small table.
  - `example("example")`: a tag after every made-up name, address or wording.
  A question that asks to approve several things (ten rules, five files) lists all of them in
  its figure. Short `<p>` lines inside the figure may carry what the picture cannot.
- `options`: 2 to 4, each with a `label` (a few words) and an `effect` (what happens if
  chosen, one short line). `y`/`n` as keys for yes/no, otherwise `a`, `b`, `c`.
  Mark the one you recommend with `recommended: true`; at most one per question.
  A question with no sensible options gets none: only the text field.
- `detail`: optional, behind "More". Rarely needed now that the figure carries the context.
- If a question needs more than this, it is two questions.

## What the page does by itself

- Every intro block and every question starts minimized; a click on its headline or its
  arrow opens it. The floating sidebar lists them all, jumps to one, minimizes or maximizes
  all, and can be hidden.
- A question without an answer is flagged "Needs your answer".
- A block or question whose content differs from what the user last had open is flagged
  "Changed", a question they have never seen "New". Opening it clears the flag at the next
  load. So that this works across updates: keep a question's number as long as it is the
  same question, and keep the headlines of the intro blocks.
- So the titles carry the page: a question's `title` and each intro block's `<h2>` must say
  enough on their own, minimized.

## Answers

The page builds lines in the chat's shorthand: `5b · In der Datenbank — note`, `6d`, `7?`,
`8: free text`. "Submit" sends them to the chat through the live server: the waiter you
started ends and prints them. Without the live server the button copies them and the user
pastes them. Treat each line like the same answer
typed in the chat: `d` defers, `?` asks for an explanation, text is the answer or a
suggestion to weigh.

If questions stay open after an answer round, republish the same page (same slug) with only
the open ones and any new ones.

## Publishing

Local and live ([live.md](../live/live.md)): the page is for the user and holds internal
details. Type `decision`. "Explain more" is then answered on the page; without the live server
it is an answer for the chat (`7?`). Hosted only when the user asks to share it, and then
without the live server.

When the answers arrive, read `live-log.md` next to the page first.
