// Runs the live server against a stand-in for claude and for publish-artifact.
// node --test server.spec.mjs

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const folder = mkdtempSync(join(tmpdir(), "artifact-live-"));
const page = join(folder, "index.html");
const published = join(folder, "published.txt");
let server;
let address;
let token;

// Stand-in for claude: replies with what it was asked, and edits the page when asked to "change".
function writeFakeClaude() {
  const path = join(folder, "fake-claude.mjs");
  const lines = [
    "#!/usr/bin/env node",
    'import { readFileSync, writeFileSync } from "node:fs";',
    'const input = readFileSync(0, "utf8");',
    `const page = ${JSON.stringify(page)};`,
    'if (input.includes("change it")) {',
    '  writeFileSync(page, readFileSync(page, "utf8").replace("old words", "new words"));',
    "}",
    'const resumed = process.argv.includes("--resume");',
    'if (input.includes("run the tests")) {',
    '  process.stdout.write(JSON.stringify({ result: "I passed it on.\\nFOR MAIN SESSION: The user wants the tests run." }));',
    '  process.exit(0);',
    "}",
    'process.stdout.write(JSON.stringify({ result: (resumed ? "again: " : "first: ") + input.split("\\n").pop() }));',
  ];
  writeFileSync(path, lines.join("\n"));
  chmodSync(path, 0o755);
  return path;
}

function writeFakePublish() {
  const path = join(folder, "fake-publish.sh");
  writeFileSync(path, `#!/bin/sh\necho "$@" >> ${published}\necho https://example.test/page/\n`);
  chmodSync(path, 0o755);
  return path;
}

function startServer() {
  writeFileSync(page, "<html><body><p>old words</p>\n</body></html>");
  writeFileSync(join(folder, "context.md"), "Test context.");
  const environment = { ...process.env, ARTIFACT_LIVE_CLAUDE: writeFakeClaude(), ARTIFACT_LIVE_PUBLISH: writeFakePublish(), ARTIFACT_LIVE_PAGE_CHECK_MS: "50" };
  const args = [join(here, "server.mjs"), "--page", page, "--slug", "test-page", "--context", join(folder, "context.md")];
  server = spawn("node", args, { env: environment });
  return new Promise((done, failed) => {
    server.stderr.on("data", (chunk) => failed(new Error(String(chunk))));
    server.stdout.on("data", (chunk) => {
      const found = String(chunk).match(/live (http:\S+)\/\?token=(\w+)/);
      if (found) {
        address = found[1];
        token = found[2];
        done();
      }
    });
  });
}

/** How often the page was published so far. */
const publishCount = () => readFileSync(published, "utf8").trim().split("\n").length;

/** Waits until the page was published this many times. */
async function publishedTimes(count) {
  while (publishCount() < count) {
    await new Promise((done) => setImmediate(done));
  }
}

function ask(body) {
  return fetch(`${address}/ask?token=${token}`, { method: "POST", body: JSON.stringify(body) });
}

before(startServer);
after(() => server.kill());

test("start writes the live tag into the page and publishes it", () => {
  assert.match(readFileSync(page, "utf8"), /<script data-artifact-live src="http:\/\/127\.0\.0\.1:\d+\/client\.js\?token=\w+"><\/script>\n<\/body>/);
  assert.match(readFileSync(published, "utf8"), /--local .*index\.html test-page/);
});

test("a wrong token is refused", async () => {
  const response = await fetch(`${address}/threads?token=wrong`);
  assert.equal(response.status, 403);
});

test("the client script is served", async () => {
  const response = await fetch(`${address}/client.js?token=${token}`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /artifactLive/);
});

test("a question is answered and kept as a thread", async () => {
  const response = await ask({ about: "Question 5", selected: "", comment: "explain" });
  const thread = await response.json();
  assert.equal(thread.reply, "first: The user says: explain");
  assert.equal(thread.changed, false);
  const threads = await (await fetch(`${address}/threads?token=${token}`)).json();
  assert.equal(threads.length, 1);
  assert.match(readFileSync(join(folder, "live-log.md"), "utf8"), /User: explain/);
});

test("a reply is kept in the thread of the question it answers", async () => {
  const thread = await (await ask({ about: "Question 5", selected: "", comment: "and why?", parent: 0 })).json();
  assert.equal(thread.parent, 0);
  const threads = await (await fetch(`${address}/threads?token=${token}`)).json();
  assert.equal(threads.at(-1).parent, 0);
  assert.equal(threads[0].parent, null);
});

test("a change request edits the page, keeps the tag and publishes again", async () => {
  const response = await ask({ about: "", selected: "old words", comment: "change it" });
  const thread = await response.json();
  assert.equal(thread.changed, true);
  assert.match(thread.reply, /^again: /);
  const html = readFileSync(page, "utf8");
  assert.match(html, /new words/);
  assert.equal(html.match(/data-artifact-live/g).length, 1);
  assert.equal(readFileSync(published, "utf8").trim().split("\n").length, 2);
});

test("a page edited on disk is published again, with the tag put back", async () => {
  const count = publishCount();
  writeFileSync(page, "<html><body><p>edited by the main session</p>\n</body></html>");
  await publishedTimes(count + 1);
  const html = readFileSync(page, "utf8");
  assert.match(html, /edited by the main session/);
  assert.equal(html.match(/data-artifact-live/g).length, 1);
});

function submit(body) {
  return fetch(`${address}/submit?token=${token}`, { method: "POST", body: JSON.stringify(body) });
}

test("submitted answers are written to answers.md and noted in the log", async () => {
  const response = await submit({ title: "Open questions", text: "5a · Yes\n6: free text" });
  assert.equal(response.status, 200);
  const answers = readFileSync(join(folder, "answers.md"), "utf8");
  assert.match(answers, /^# Open questions\n/);
  assert.match(answers, /5a · Yes\n6: free text/);
  assert.match(readFileSync(join(folder, "live-log.md"), "utf8"), /The user submitted answers/);
});

test("a message for the main session is cut from the reply and written to to-main.md", async () => {
  const thread = await (await ask({ about: "Status", selected: "", comment: "run the tests" })).json();
  assert.equal(thread.reply, "I passed it on.");
  assert.equal(thread.toMain, "The user wants the tests run.");
  const toMain = readFileSync(join(folder, "to-main.md"), "utf8");
  assert.match(toMain, /Where: Status\nUser: run the tests\nHelper: The user wants the tests run\./);
  assert.match(readFileSync(join(folder, "live-log.md"), "utf8"), /Passed on to the main session: The user wants the tests run\./);
});

test("a plain answer writes nothing for the main session", async () => {
  const before = readFileSync(join(folder, "to-main.md"), "utf8");
  const thread = await (await ask({ about: "", selected: "", comment: "explain again" })).json();
  assert.equal(thread.toMain, "");
  assert.equal(readFileSync(join(folder, "to-main.md"), "utf8"), before);
});

test("empty answers are refused", async () => {
  const response = await submit({ title: "Open questions", text: " " });
  assert.equal(response.status, 400);
});

test("an empty comment is refused", async () => {
  const response = await ask({ comment: "  " });
  assert.equal(response.status, 400);
});
