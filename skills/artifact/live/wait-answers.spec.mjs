// node --test wait-answers.spec.mjs

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

function newFolder() {
  const folder = mkdtempSync(join(tmpdir(), "artifact-wait-"));
  writeFileSync(join(folder, "index.html"), "<html></html>");
  return folder;
}

// Starts the waiter and resolves once it says it is waiting.
function startWaiter(folder) {
  const waiter = spawn("node", [join(here, "wait-answers.mjs"), "--page", join(folder, "index.html")]);
  let printed = "";
  const ended = new Promise((done) => {
    waiter.on("exit", (code) => done({ code, printed }));
  });
  return new Promise((ready) => {
    waiter.stdout.on("data", (chunk) => {
      printed += chunk;
      if (printed.includes("waiting for answers")) {
        ready({ waiter, ended });
      }
    });
  });
}

test("it prints the answers and ends once they are submitted", async () => {
  const folder = newFolder();
  const { ended } = await startWaiter(folder);
  writeFileSync(join(folder, "answers.md"), "# Page\n\n5a · Yes\n");
  const { code, printed } = await ended;
  assert.equal(code, 0);
  assert.match(printed, /5a · Yes/);
});

test("it prints a message for the main session and ends", async () => {
  const folder = newFolder();
  const { ended } = await startWaiter(folder);
  writeFileSync(join(folder, "to-main.md"), "## now\n\nUser: run the tests\n\n");
  const { code, printed } = await ended;
  assert.equal(code, 0);
  assert.match(printed, /User: run the tests/);
});

test("a message that came while no waiter ran is printed at the next start, once", async () => {
  const folder = newFolder();
  writeFileSync(join(folder, "to-main.md"), "## earlier\n\nUser: first\n\n");
  const first = spawn("node", [join(here, "wait-answers.mjs"), "--page", join(folder, "index.html")]);
  let printed = "";
  first.stdout.on("data", (chunk) => {
    printed += chunk;
  });
  await new Promise((done) => first.on("exit", done));
  assert.match(printed, /User: first/);
  const { waiter, ended } = await startWaiter(folder);
  writeFileSync(join(folder, "to-main.md"), "## earlier\n\nUser: first\n\n## later\n\nUser: second\n\n");
  const second = await ended;
  assert.match(second.printed, /User: second/);
  assert.doesNotMatch(second.printed, /User: first/);
  waiter.kill();
});

test("answers from before the start do not count", async () => {
  const folder = newFolder();
  const answersFile = join(folder, "answers.md");
  writeFileSync(answersFile, "old answers\n");
  const longAgo = new Date(Date.now() - 60 * 1000);
  utimesSync(answersFile, longAgo, longAgo);
  const { waiter, ended } = await startWaiter(folder);
  writeFileSync(join(folder, "other.txt"), "something else changed");
  writeFileSync(answersFile, "new answers\n");
  const { printed } = await ended;
  assert.match(printed, /new answers/);
  assert.doesNotMatch(printed, /old answers/);
  waiter.kill();
});
