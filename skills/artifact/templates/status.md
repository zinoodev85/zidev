# Template: status

One page for work that goes on over many steps (a feature being built, a migration, a long
investigation). The user opens it once and keeps it open. It always says where things stand,
what changed since they last looked, and what waits for them. They answer questions on it,
and comment on any text; the answers are written into the page.

Use it when the work will come back to the user several times. One round of questions is
the questions template; a finished story is a presentation.

The page is `questions.html` next to this file, the same as for the questions template: copy
it and change only the content `<script>` block (`page` and `questions`). Read
[questions.md](questions.md) for how a question is written. Everything there holds here.

## Content

`page.intro` has two blocks (`<section class="intro">`), then `page.data` adds the data
cards, in this order, and nothing else (no "Words used below" block, unlike the questions
template):

1. **Progress.** The whole way in three to five `steps(step(...))`. A done step is mint with
   `"✓"` as its number, the current one butter with `"→"`, later ones peach with their
   number. One line each on what it means now ("102 tests green, not committed").
2. **Since you last looked.** What was done or changed after the user's last answers, as
   `row(name, what)` lines in a `<div class="fig">`: a name of two or three words, then one
   plain sentence. Newest round only; older rounds go. Where the user can try something,
   say how in one line under it.
3. **Data** (`page.data`, after the intro, not in it): the work's important numbers and facts
   as cards: tests passing, timings before and after, counts found, results side by side. Each
   card is `{ title, lead?, blocks }`; a block is tiles, bars, split, columns, lines, table or
   text, in the shapes the "Data cards" block of `questions.html` lists. The page draws them,
   charts included. Keep a card's title from round to round and update its numbers; only data
   the work really produced.

- The page flags by itself what changed since the user last had it open and what needs
  their answer (see "What the page does by itself" in questions.md). Help it: same question,
  same number; same intro headlines every round.
- `page.pill`: the date of the last update and how many questions are open
  ("Updated 7 Dec · 5 open questions"). The user sees at a glance whether it moved.
- `page.titleHtml`: what the work is and that this is its current state.
- `page.subline`: says that the page is kept current, how to answer and how to ask.
- `questions`: only what is open now. An answered question comes off the page; what was
  built from it appears under "Since you last looked". With no open question the list is
  empty and the page hides its answer bar.
- A question the user put to you ("is it completely specced?") gets your honest answer in
  the question's title and figure, not a yes/no handed back to them.

## Running it

Local and live, type `status` while the work runs: follow [live.md](../live/live.md) to
start the server and the waiter. Then, for as long as the work goes on:

- **After every step** that changes what the page says, edit the page file. The server
  publishes it by itself. Do this without being asked, before you report in the chat.
- **When the helper passes a comment on** (the waiter ends with it): do what the user said,
  put the result on the page, start the waiter again.
- **When answers arrive** (the waiter ends): read `live-log.md`, act on the answers, then
  rewrite the page: answered questions off, the results under "Since you last looked", new
  questions in. Start the waiter again.
- **Answers given in the chat** count the same: take those questions off the page too.
- **Keep `context.md` current**, so the helper answers from today's state.
- **At the end** the page says so: every step done, no question open, and where the result
  is. Then the server may stop.

The chat reply after an update stays short: what changed, how many questions are open, the
link.
