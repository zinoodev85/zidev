// Live client of an artifact page. Loaded from the live server, so a page without a
// running server simply has none of this.
(() => {
  const source = new URL(document.currentScript.src);
  const token = source.searchParams.get("token");
  const german = document.documentElement.lang.startsWith("de");
  const words = german
    ? { comment: "Kommentieren", send: "Senden", placeholder: "Frage oder Änderungswunsch …", reply: "Antworten …", thinking: "denkt nach …", changed: "Text geändert", failed: "Keine Antwort" }
    : { comment: "Comment", send: "Send", placeholder: "Question or change request …", reply: "Reply …", thinking: "thinking …", changed: "Text changed", failed: "No answer" };
  const threads = [];

  const style = document.createElement("style");
  style.textContent = `
    .al-button, .al-composer, .al-thread { font: 14px/1.45 Inter, system-ui, sans-serif; color: #262338; }
    .al-button, .al-composer { z-index: 1000; }
    .al-button { position: absolute; border: 0; border-radius: 999px; padding: 6px 14px; background: #262338; color: white; font-weight: 600; cursor: pointer; box-shadow: 0 6px 18px rgba(38,35,56,.25); }
    .al-composer { position: absolute; width: min(320px, calc(100vw - 24px)); background: white; border-radius: 18px; padding: 12px; box-shadow: 0 12px 32px rgba(38,35,56,.18); }
    .al-composer textarea { display: block; width: 100%; min-height: 64px; margin: 0 0 8px; border: 1px solid #e4e0ea; border-radius: 12px; padding: 8px 10px; font: inherit; background: #fbf9f6; resize: vertical; }
    .al-send { border: 0; border-radius: 999px; padding: 7px 16px; background: #6a56c9; color: white; font: inherit; font-weight: 600; cursor: pointer; }
    .al-thread { margin: 16px 0 0; padding: 14px 16px; border-radius: 16px; background: #f4f1fd; text-align: left; }
    .al-exchange + .al-exchange { margin-top: 12px; padding-top: 12px; border-top: 1px solid #e2dcf5; }
    .al-answer { display: flex; gap: 8px; align-items: flex-end; margin-top: 12px; }
    .al-answer textarea { flex: 1; min-height: 38px; height: 38px; margin: 0; border: 1px solid #e2dcf5; border-radius: 12px; padding: 8px 10px; font: inherit; background: white; resize: vertical; }
    .al-quote { margin: 0 0 6px; padding-left: 10px; border-left: 3px solid #fdf2cc; color: #7b778f; font-size: 13px; }
    .al-comment { margin: 0 0 6px; font-weight: 600; }
    .al-reply { margin: 0; white-space: pre-wrap; }
    .al-note { display: inline-block; margin-top: 6px; padding: 1px 8px; border-radius: 999px; background: #d9f2e6; color: #2f8f68; font-size: 12px; font-weight: 600; }
    .al-muted { color: #7b778f; margin: 0; }
  `;
  document.head.append(style);

  function element({ tag, className, text }) {
    const created = document.createElement(tag);
    created.className = className;
    if (text) {
      created.textContent = text;
    }
    return created;
  }

  function address(path) {
    return source.origin + path + "?token=" + token;
  }

  // One question with its answer.
  function exchangeBlock(thread) {
    const block = element({ tag: "div", className: "al-exchange" });
    if (thread.selected) {
      block.append(element({ tag: "p", className: "al-quote", text: thread.selected }));
    }
    block.append(element({ tag: "p", className: "al-comment", text: thread.comment }));
    if (thread.reply === undefined) {
      block.append(element({ tag: "p", className: "al-muted", text: words.thinking }));
      return block;
    }
    block.append(element({ tag: "p", className: "al-reply", text: thread.reply }));
    if (thread.changed) {
      block.append(element({ tag: "span", className: "al-note", text: words.changed }));
    }
    return block;
  }

  // A thread is a first question and every reply to it. Replies carry the first one's index as `parent`.
  const isFirst = (thread) => thread.parent === undefined || thread.parent === null;
  const exchangesOf = (first) => threads.filter((thread, index) => index === first || thread.parent === first);

  // The field under a thread, to reply to the answer.
  function replyForm(first) {
    const form = element({ tag: "div", className: "al-answer" });
    const field = element({ tag: "textarea", className: "" });
    field.placeholder = words.reply;
    const sendButton = element({ tag: "button", className: "al-send", text: words.send });
    sendButton.type = "button";
    sendButton.addEventListener("click", () => {
      const comment = field.value.trim();
      if (comment !== "") {
        ask({ about: threads[first].about, selected: "", comment, parent: first });
      }
    });
    form.append(field, sendButton);
    return form;
  }

  function threadBlock(first) {
    const block = element({ tag: "div", className: "al-thread" });
    block.append(...exchangesOf(first).map(exchangeBlock), replyForm(first));
    return block;
  }

  // Where a thread shows: the card or section its text sits in.
  function blockFor(thread) {
    for (const block of document.querySelectorAll(".card, section, article")) {
      if (placeOf(block) === thread.about) {
        return block;
      }
    }
    return document.querySelector("main") || document.body;
  }

  // Puts every question and its answer into the page, under the part it is about.
  // Runs again whenever the page changes, so a card that was drawn anew gets its threads back.
  function showThreads() {
    threads.forEach((thread, index) => {
      if (!isFirst(thread)) {
        return;
      }
      const state = exchangesOf(index).map((exchange) => (exchange.reply === undefined ? "asked" : "answered")).join(" ");
      const target = blockFor(thread);
      const shown = document.querySelector('.al-thread[data-thread="' + index + '"]');
      if (shown && shown.dataset.state === state && shown.parentElement === target) {
        return;
      }
      if (shown) {
        shown.remove();
      }
      const block = threadBlock(index);
      block.dataset.thread = index;
      block.dataset.state = state;
      target.append(block);
    });
  }

  async function ask({ about, selected, comment, parent }) {
    const thread = { about, selected, comment, parent };
    threads.push(thread);
    showThreads();
    const first = isFirst(thread) ? threads.length - 1 : parent;
    document.querySelector('.al-thread[data-thread="' + first + '"]').scrollIntoView({ block: "nearest", behavior: "smooth" });
    try {
      const response = await fetch(address("/ask"), { method: "POST", body: JSON.stringify(thread) });
      const answered = await response.json();
      thread.reply = answered.reply || words.failed + ": " + answered.error;
      thread.changed = answered.changed === true;
    } catch (error) {
      thread.reply = words.failed + ": " + error.message;
    }
    showThreads();

    // After a text change the page is loaded again; the thread comes back from the server.
    if (thread.changed) {
      location.reload();
    }
  }

  // Sends the user's answers to the chat. Throws when the server did not take them.
  async function submit({ title, text }) {
    const response = await fetch(address("/submit"), { method: "POST", body: JSON.stringify({ title, text }) });
    if (!response.ok) {
      throw new Error("answers were not taken");
    }
  }

  // Says where on the page a piece of text sits: the nearest card or section and its headline.
  function placeOf(node) {
    const start = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    const block = start.closest(".card, section, article");
    if (block === null) {
      return document.title;
    }
    const number = block.querySelector(".number");
    const headline = block.querySelector("h1, h2, h3");
    const parts = [];
    if (number) {
      parts.push("Question " + number.textContent);
    }
    if (headline) {
      parts.push(headline.textContent);
    }
    return parts.join(": ") || document.title;
  }

  let floating = null;

  function clearFloating() {
    if (floating) {
      floating.remove();
      floating = null;
    }
  }

  function placeFloating({ created, rectangle }) {
    clearFloating();
    floating = created;
    document.body.append(created);
    const left = Math.min(rectangle.left + scrollX, scrollX + innerWidth - created.offsetWidth - 12);
    created.style.left = Math.max(12, left) + "px";
    created.style.top = rectangle.bottom + scrollY + 8 + "px";
  }

  function openComposer({ selected, about, parent, rectangle }) {
    const composer = element({ tag: "div", className: "al-composer" });
    const field = element({ tag: "textarea", className: "" });
    field.placeholder = words.placeholder;
    const sendButton = element({ tag: "button", className: "al-send", text: words.send });
    sendButton.type = "button";
    sendButton.addEventListener("click", () => {
      const comment = field.value.trim();
      if (comment === "") {
        return;
      }
      clearFloating();
      ask({ about, selected, comment, parent });
    });
    composer.append(field, sendButton);
    placeFloating({ created: composer, rectangle });
    field.focus();
  }

  function offerComment() {
    const selection = getSelection();
    const selected = selection.toString().trim();
    if (selected.length < 3 || selection.rangeCount === 0) {
      return;
    }
    const anchor = selection.anchorNode;
    const inside = anchor.nodeType === Node.TEXT_NODE ? anchor.parentElement : anchor;
    if (inside.closest(".al-composer, textarea, input")) {
      return;
    }
    const rectangle = selection.getRangeAt(0).getBoundingClientRect();

    // Text selected inside an answer is a reply in that thread.
    const within = inside.closest(".al-thread");
    const parent = within ? Number(within.dataset.thread) : undefined;
    const about = within ? threads[parent].about : placeOf(anchor);
    const button = element({ tag: "button", className: "al-button", text: words.comment });
    button.type = "button";
    button.addEventListener("click", () => openComposer({ selected, about, parent, rectangle }));
    placeFloating({ created: button, rectangle });
  }

  document.addEventListener("mouseup", (event) => {
    if (floating && floating.contains(event.target)) {
      return;
    }
    clearFloating();
    setTimeout(offerComment, 0);
  });

  async function start() {
    const response = await fetch(address("/threads"));
    threads.push(...(await response.json()));
    showThreads();
    new MutationObserver(showThreads).observe(document.body, { childList: true, subtree: true });
    window.artifactLive = { ask, submit };
    document.dispatchEvent(new Event("artifact-live-ready"));
  }

  start();
})();
