# Live pages

A local page can talk back while the user reads it: "Explain more" is answered on the page,
and the user can select any text, comment on it, and get an answer or a changed text. A
Sonnet session, the helper, does this, so nothing waits for the main session.

The helper only explains and rewords. What the user says on the page that is work, an order,
a decision or a correction, the helper passes on to the main session, and the main session
does it. What the user says on the page counts the same as what they type in the chat.

Only for pages published locally (`--local`). Never start it for a hosted page: other
readers have no server, and the page would carry a dead script tag.

## Start

1. Build the page as one HTML file in its own scratch folder, e.g. `<scratchpad>/<slug>/index.html`.
2. Write `context.md` next to it. It is all the helper knows, so write it for a reader who
   was not in the chat:
   - what the page is and who reads it,
   - the idea or topic in plain words, with the facts and decisions so far,
   - what is not decided or not built, and which names on the page are examples,
   - the words the page uses,
   - the files it may read for facts, as absolute paths,
   - where the page's text sits in the file and what it must not touch.
3. Start the server in the background (Bash with `run_in_background`), instead of publishing
   yourself:

   `node ~/.claude/skills/artifact/live/server.mjs --page <index.html> --slug <slug> --context <context.md> --project <project> --type <type>`

   It writes its script tag into the page, publishes the page locally and prints three
   lines: `live …`, `page <url>`, `log <file>`. Give the user the `page` link.

4. Right after it, start the waiter, also in the background:

   `node ~/.claude/skills/artifact/live/wait-answers.mjs --page <index.html>`

   It ends when the page has something for you, and prints it: the answers the user sent
   with "Submit", or a message the helper passed on from a comment. That brings you back
   into the chat: read `live-log.md`, then act on it as if the user had typed it. Then
   update the page and start the waiter again. **Keep one waiter running for as long as the
   server runs**: without it nothing the user says on the page reaches you. A message that
   comes while no waiter runs is kept and printed by the next one.

It stops by itself after 12 hours without a request (`ARTIFACT_LIVE_IDLE_MS` sets another limit), or when the session ends. The page then
works as a plain page: "Explain more" goes back to being an answer for the chat.

## What it does

- One Sonnet session per server. The first question starts it with `context.md`; later ones
  continue it, so it remembers the talk.
- It may read files and edit the page file. Nothing else: no shell, no other file.
- When a comment is for the main session, it ends its answer with a `FOR MAIN SESSION:`
  line. The server cuts that line from what the user reads and appends the message to
  `to-main.md` next to the page, where the waiter picks it up.
- After an edit the server publishes the page again and the open page reloads.
- Every exchange is appended to `live-log.md` next to the page.
- "Submit" on a questions page writes the answers to `answers.md` next to the page.

## Keep it current

A live page is not a snapshot. While the work it is about goes on, keep it up to date: after
each step that changes what the page says (answers taken in, something built, a new
question), edit the page file. The server sees the edit within seconds, publishes the page
again and the open tab reloads. Do not restart the server for it. Update `context.md` too,
so the helper knows the new state. The [status template](../templates/status.md) is the
page made for this.

## Afterwards

When the answers arrive (the waiter ends, or the user pastes them), read `live-log.md` first: it says what
was explained and which texts were changed. The page file in the scratch folder is the
current text. To change the page yourself while the server runs, edit that file and publish
it with the same slug; the script tag stays in the file.

## Parts

- `wait-answers.mjs`: ends when `answers.md` appears next to the page or `to-main.md` grows,
  and prints what is new. `to-main.read` keeps how much of `to-main.md` was printed.
  `wait-answers.spec.mjs` checks it.
- `server.mjs`: the server. `server.spec.mjs` runs it against stand-ins (`node --test`).
- `client.js`: what the page loads. It adds the comment button on selected text, writes
  every question and its answer into the page under the part it is about (no floating chat
  box), with a reply field under each answer; text selected inside an answer can be
  commented too and stays in that thread. It sets `window.artifactLive.ask({ about, selected, comment })` and
  `window.artifactLive.submit({ title, text })` for templates.
