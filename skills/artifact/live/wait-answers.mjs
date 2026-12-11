#!/usr/bin/env node
// Waits until the live page has something for the main session, prints it and ends:
// answers the user submitted, or a message the page's helper passed on.
// Started in the background, its end brings them into the chat.
//
// node wait-answers.mjs --page <index.html>

import { existsSync, readFileSync, statSync, watch, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: { page: { type: "string" } } });
if (!values.page) {
  process.stderr.write("usage: wait-answers.mjs --page <index.html>\n");
  process.exit(1);
}
const folder = dirname(resolve(values.page));
const answersFile = join(folder, "answers.md");
const toMainFile = join(folder, "to-main.md");
const readUpToFile = join(folder, "to-main.read");
const startedAt = Date.now();

// Answers from before the start were already read, so only a newer file counts.
function hasNewAnswers() {
  return existsSync(answersFile) && statSync(answersFile).mtimeMs > startedAt;
}

// How much of to-main.md an earlier waiter already printed.
function readUpTo() {
  if (!existsSync(readUpToFile)) {
    return 0;
  }
  return Number(readFileSync(readUpToFile, "utf8"));
}

// Messages are kept by position, so one that came while no waiter ran is not lost.
function unreadMessages() {
  if (!existsSync(toMainFile)) {
    return "";
  }
  return readFileSync(toMainFile, "utf8").slice(readUpTo());
}

function printMessages(messages) {
  writeFileSync(readUpToFile, String(readUpTo() + messages.length));
  process.stdout.write("The page's helper passed this on from the user:\n\n" + messages);
}

const waiting = unreadMessages();
if (waiting !== "") {
  printMessages(waiting);
  process.exit(0);
}

const watcher = watch(folder, () => {
  const messages = unreadMessages();
  if (messages !== "") {
    watcher.close();
    printMessages(messages);
    return;
  }
  if (!hasNewAnswers()) {
    return;
  }
  watcher.close();
  process.stdout.write(readFileSync(answersFile, "utf8"));
});
process.stdout.write("waiting for answers in " + answersFile + "\n");
