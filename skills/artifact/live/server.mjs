#!/usr/bin/env node
// Live helper for one artifact page: the page sends questions and comments here,
// a Sonnet session answers them, may edit the page's text and passes work on to the main session.
//
// node server.mjs --page <index.html> --slug <slug> --context <context.md> [--project <p> --type <t>]

import { execFile } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
const claudeCommand = process.env.ARTIFACT_LIVE_CLAUDE || "claude";
const publishCommand = process.env.ARTIFACT_LIVE_PUBLISH || "publish-artifact";
const pageCheckMs = Number(process.env.ARTIFACT_LIVE_PAGE_CHECK_MS || 2000);
const idleLimitMs = Number(process.env.ARTIFACT_LIVE_IDLE_MS || 12 * 60 * 60 * 1000);
const answerLimitMs = 4 * 60 * 1000;
const liveTag = /\n?<script data-artifact-live[^>]*><\/script>/;

const rules = `You are the live helper of a page the user is reading right now in their browser.
They either ask for more explanation, or they selected a piece of the page's text and commented on it.

How to answer:
- Short. Plain words, short sentences. About 60 words, more only when they ask for depth.
- Plain text only. No markdown, no headings, no lists with symbols.
- Explain with what is in the context below and in the files it names. Read those files when you need a fact.
- If you do not know, say so. Never invent a fact.

When to change the page:
- If the comment asks for a change, or shows that a text on the page is wrong or unclear, edit the page file with the Edit tool.
- Change only wording. Keep the HTML and JavaScript valid, keep the structure and the look.
- Then say in one line what you changed.
- The page file is the only file you may change.

When it is for the main session:
- You only explain and reword. The main session does the work: it builds, runs, changes files other than the page, and takes the user's decisions.
- If the comment asks for work, gives an order, takes a decision, answers a question of the page, or corrects a fact the work rests on, pass it on.
- To pass it on, end your answer with one last line that starts with "FOR MAIN SESSION: " and says in one or two sentences what the user wants, in your own words, complete enough to act on without the page.
- Tell the user in your answer that you passed it on. Never say the work is done or started: you cannot know.
- A plain question you answered yourself is not passed on.

Decisions stay with the user. If the page asks them a question, do not answer it for them:
explain the options and what each one leads to.`;

function readOptions() {
  const { values } = parseArgs({
    options: {
      page: { type: "string" },
      slug: { type: "string" },
      context: { type: "string" },
      project: { type: "string" },
      type: { type: "string" },
    },
  });
  if (!values.page || !values.slug || !values.context) {
    throw new Error("usage: server.mjs --page <index.html> --slug <slug> --context <context.md>");
  }
  return { ...values, page: realpathSync(resolve(values.page)), context: resolve(values.context) };
}

function fingerprint(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

// Runs a command and gives back what it printed. Text for the command goes in through stdin.
function run({ command, args, input, cwd }) {
  return new Promise((done, failed) => {
    const child = execFile(command, args, { cwd, timeout: answerLimitMs, maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        failed(new Error(stderr.trim() || error.message));
        return;
      }
      done(stdout);
    });
    child.stdin.end(input || "");
  });
}

// The page loads the client from this server. The tag carries the address and the token.
function writeLiveTag({ page, address, token }) {
  const tag = `\n<script data-artifact-live src="${address}/client.js?token=${token}"></script>`;
  const html = readFileSync(page, "utf8").replace(liveTag, "");
  if (!html.includes("</body>")) {
    throw new Error("page has no </body>: " + page);
  }
  writeFileSync(page, html.replace("</body>", tag.trimStart() + "\n</body>"));
}

// Adds the live tag and publishes the page as it is on disk now.
async function publishPage({ state, options }) {
  writeLiveTag({ page: options.page, address: state.address, token: state.token });
  const published = await publish(options);
  state.published = fingerprint(options.page);
  return published;
}

// The main session keeps the page current by editing its file: a file that differs from
// what was published last is published again.
function publishWhenEdited({ state, options }) {
  const timer = setInterval(() => {
    if (state.answering || fingerprint(options.page) === state.published) {
      return;
    }
    state.queue = state.queue.then(() => publishPage({ state, options })).catch(() => {});
  }, pageCheckMs);
  timer.unref();
}

function publish(options) {
  const args = ["--local", options.page, options.slug];
  if (options.project) {
    args.push("--project", options.project);
  }
  if (options.type) {
    args.push("--type", options.type);
  }
  return run({ command: publishCommand, args });
}

function questionText({ about, selected, comment, parent }) {
  const lines = [];
  if (parent !== null) {
    lines.push("This is a reply to your earlier answer in the same thread.");
  }
  if (about) {
    lines.push("Where on the page: " + about);
  }
  if (selected) {
    lines.push("Selected text: " + JSON.stringify(selected));
  }
  lines.push("The user says: " + comment);
  return lines.join("\n");
}

function firstPrompt({ options, question }) {
  const context = readFileSync(options.context, "utf8");
  return `${rules}\n\nPage file: ${options.page}\n\n# Context\n\n${context}\n\n# First message\n\n${question}`;
}

// One Sonnet session per server: the first call starts it, later calls continue it.
function askSonnet({ state, options, question }) {
  const args = ["-p", "--model", "sonnet", "--output-format", "json", "--strict-mcp-config", "--setting-sources", "project"];
  args.push("--allowedTools", "Read", "Grep", "Glob", `Edit(/${options.page})`);
  let input = question;
  if (state.started) {
    args.push("--resume", state.sessionId);
  } else {
    args.push("--session-id", state.sessionId);
    input = firstPrompt({ options, question });
  }
  return run({ command: claudeCommand, args, input, cwd: dirname(options.page) });
}

// The helper's last line may be a message for the main session: it is cut from what the user reads.
function splitReply(reply) {
  const found = reply.match(/\n?^FOR MAIN SESSION:(.*)$/m);
  if (found === null) {
    return { reply, toMain: "" };
  }
  return { reply: reply.slice(0, found.index).trim(), toMain: found[1].trim() };
}

async function answer({ state, options, request }) {
  const before = fingerprint(options.page);
  state.answering = true;
  const output = await askSonnet({ state, options, question: questionText(request) }).finally(() => {
    state.answering = false;
  });
  state.started = true;
  const changed = fingerprint(options.page) !== before;
  if (changed) {
    await publishPage({ state, options });
  }
  const { reply, toMain } = splitReply(JSON.parse(output).result.trim());
  return { ...request, reply, toMain, changed, at: new Date().toISOString() };
}

function remember({ state, thread }) {
  state.threads.push(thread);
  writeFileSync(state.threadsFile, JSON.stringify(state.threads, null, 2));
  const lines = [`## ${thread.at}`, ""];
  if (thread.about) {
    lines.push("Where: " + thread.about);
  }
  if (thread.selected) {
    lines.push("Selected: " + JSON.stringify(thread.selected));
  }
  lines.push("User: " + thread.comment, "", "Reply: " + thread.reply);
  if (thread.changed) {
    lines.push("", "The page text was changed.");
  }
  if (thread.toMain) {
    lines.push("", "Passed on to the main session: " + thread.toMain);
    tellMain({ state, thread });
  }
  appendFileSync(state.logFile, lines.join("\n") + "\n\n");
}

// wait-answers.mjs watches to-main.md and brings each new message into the chat.
function tellMain({ state, thread }) {
  const lines = [`## ${thread.at}`, ""];
  if (thread.about) {
    lines.push("Where: " + thread.about);
  }
  if (thread.selected) {
    lines.push("Selected: " + JSON.stringify(thread.selected));
  }
  lines.push("User: " + thread.comment, "Helper: " + thread.toMain);
  appendFileSync(state.toMainFile, lines.join("\n") + "\n\n");
}

function readBody(request) {
  return new Promise((done, failed) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => done(body));
    request.on("error", failed);
  });
}

function send({ response, status, type, body }) {
  response.writeHead(status, {
    "Content-Type": type,
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Private-Network": "true",
    "Cache-Control": "no-store",
  });
  response.end(body);
}

function sendJson({ response, status, value }) {
  send({ response, status, type: "application/json", body: JSON.stringify(value) });
}

// Questions are answered one after the other: they share one Sonnet session and one page file.
async function handleAsk({ state, options, request, response }) {
  const body = JSON.parse(await readBody(request));
  if (typeof body.comment !== "string" || body.comment.trim() === "") {
    sendJson({ response, status: 400, value: { error: "comment is missing" } });
    return;
  }
  // A reply names the thread it belongs to: the index of that thread's first question.
  const parent = Number.isInteger(body.parent) && body.parent >= 0 ? body.parent : null;
  const asked = { about: body.about || "", selected: body.selected || "", comment: body.comment.trim(), parent };
  const waiting = state.queue.then(() => answer({ state, options, request: asked }));
  state.queue = waiting.catch(() => {});
  const thread = await waiting;
  remember({ state, thread });
  sendJson({ response, status: 200, value: thread });
}

// The user's answers go into answers.md, where wait-answers.mjs picks them up for the chat.
async function handleSubmit({ state, request, response }) {
  const body = JSON.parse(await readBody(request));
  if (typeof body.text !== "string" || body.text.trim() === "") {
    sendJson({ response, status: 400, value: { error: "text is missing" } });
    return;
  }
  const at = new Date().toISOString();
  writeFileSync(state.answersFile, `# ${body.title || "Answers"}\n\nSent: ${at}\n\n${body.text.trim()}\n`);
  appendFileSync(state.logFile, `## ${at}\n\nThe user submitted answers: ${state.answersFile}\n\n`);
  sendJson({ response, status: 200, value: { sent: true } });
}

async function route({ state, options, request, response }) {
  const url = new URL(request.url, state.address);
  if (request.method === "OPTIONS") {
    send({ response, status: 204, type: "text/plain", body: "" });
    return;
  }
  if (url.searchParams.get("token") !== state.token) {
    sendJson({ response, status: 403, value: { error: "wrong token" } });
    return;
  }
  state.lastUse = Date.now();
  if (request.method === "GET" && url.pathname === "/client.js") {
    send({ response, status: 200, type: "text/javascript", body: readFileSync(join(here, "client.js")) });
    return;
  }
  if (request.method === "GET" && url.pathname === "/threads") {
    sendJson({ response, status: 200, value: state.threads });
    return;
  }
  if (request.method === "POST" && url.pathname === "/ask") {
    await handleAsk({ state, options, request, response });
    return;
  }
  if (request.method === "POST" && url.pathname === "/submit") {
    await handleSubmit({ state, request, response });
    return;
  }
  sendJson({ response, status: 404, value: { error: "not found" } });
}

function loadThreads(threadsFile) {
  if (!existsSync(threadsFile)) {
    return [];
  }
  return JSON.parse(readFileSync(threadsFile, "utf8"));
}

function listen(server) {
  return new Promise((done) => {
    server.listen(0, "127.0.0.1", () => done(server.address().port));
  });
}

function stopWhenIdle({ state, server }) {
  const timer = setInterval(() => {
    if (Date.now() - state.lastUse > idleLimitMs) {
      server.close();
      clearInterval(timer);
    }
  }, 60 * 1000);
  timer.unref();
}

async function main() {
  const options = readOptions();
  const folder = dirname(options.page);
  const state = {
    token: randomBytes(16).toString("hex"),
    sessionId: randomUUID(),
    started: false,
    queue: Promise.resolve(),
    lastUse: Date.now(),
    threadsFile: join(folder, "live-threads.json"),
    logFile: join(folder, "live-log.md"),
    answersFile: join(folder, "answers.md"),
    toMainFile: join(folder, "to-main.md"),
    threads: [],
    address: "",
    answering: false,
    published: "",
  };
  state.threads = loadThreads(state.threadsFile);
  const server = createServer((request, response) => {
    route({ state, options, request, response }).catch((error) => {
      sendJson({ response, status: 500, value: { error: error.message } });
    });
  });
  const port = await listen(server);
  state.address = "http://127.0.0.1:" + port;
  const published = await publishPage({ state, options });
  publishWhenEdited({ state, options });
  stopWhenIdle({ state, server });
  process.stdout.write(`live ${state.address}/?token=${state.token}\npage ${published.trim()}\nlog ${state.logFile}\n`);
}

main().catch((error) => {
  process.stderr.write(error.message + "\n");
  process.exit(1);
});
