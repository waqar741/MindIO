import type { Task } from "../shared/types";
import { Guard, injection, site } from "../tools/actions";
import { geminiUrl, docsEditor, initialText } from "../tools/transfer";
import { geminiPage, docsTarget, sourceSelection } from "../content/transfer";
import { observe, perform, inject, sleep } from "./control";
import { owned, tabAction } from "./tabs";

type Save = (task: Task) => Promise<void>;
type Review = (note: string) => Promise<string | undefined>;

async function current(t: Task, url: string) {
  const tab = await owned(t, t.tab);
  if (
    !tab.active ||
    tab.pendingUrl ||
    tab.url !== url ||
    site(url, t.config) !== t.origin
  )
    throw new Guard("The selected tab changed. Check it before continuing.");
}

async function insert(
  t: Task,
  url: string,
  documentId: string,
  text: string,
  signal: AbortSignal,
  save: Save,
) {
  if (!t.config.trusted)
    throw new Guard(
      "Docs insertion needs trusted input. Copy the answer or enable trusted input and resume.",
    );
  const target = { tabId: t.tab };
  const check = async () => {
    await current(t, url);
    const [state] = await chrome.scripting.executeScript({
      target: { ...target, documentIds: [documentId] },
      func: docsTarget,
      args: [url],
    });
    signal.throwIfAborted();
    if (!state?.result)
      throw new Guard(
        "Click in the document body to place a single caret, then resume. If Docs hides the editor, copy and paste the text manually.",
      );
  };
  await check();
  await chrome.debugger.attach(target, "1.3").catch(() => {
    throw new Guard(
      "Chrome could not attach for typing. Close DevTools or paste the text manually.",
    );
  });
  try {
    await check();
    t.committed = true;
    await save(t);
    await check();
    await chrome.debugger.sendCommand(target, "Input.insertText", { text });
  } finally {
    await chrome.debugger.detach(target).catch(() => {});
  }
}

async function ask(t: Task, text: string, signal: AbortSignal, save: Save) {
  const target = { tabId: t.tab };
  let documentId: string | undefined;
  const probe = async (mode: "editor" | "submit" | "reply") => {
    signal.throwIfAborted();
    const tab = await owned(t, t.tab);
    if (
      !tab.url ||
      site(tab.url, t.config) !== new URL(geminiUrl).origin ||
      tab.pendingUrl ||
      (!tab.active && mode !== "reply")
    )
      throw new Guard("The Gemini tab changed. Check it before continuing.");
    signal.throwIfAborted();
    const [page] = await chrome.scripting.executeScript({
      target: {
        ...target,
        ...(documentId ? { documentIds: [documentId] } : {}),
      },
      func: geminiPage,
      args: [mode, mode === "editor" ? "" : text, t.id],
    });
    if (!page?.result)
      throw new Guard("Can't inspect the Gemini chat. Check the tab.");
    documentId = page.documentId;
    if (page.result.error) throw new Guard(page.result.error);
    return page.result;
  };
  let typed = false;
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    const snapshot = await observe(t, signal);
    if (snapshot.wall)
      throw new Guard(
        "Complete Gemini sign-in or human verification yourself, then start a new request.",
      );
    const { editor } = await probe("editor");
    if (editor) {
      const field = snapshot.controls.find(
        (c) => c.id === editor && !c.sensitive,
      );
      if (!field) throw new Guard("Gemini's editor could not be verified.");
      const started = Date.now();
      await perform(
        t,
        snapshot,
        { action: "type", id: editor, value: text },
        signal,
      );
      t.log.push({
        action: "type",
        label: "Entered the reviewed Gemini prompt",
        ms: Date.now() - started,
        ok: true,
      });
      typed = true;
      break;
    }
    await sleep(450);
  }
  if (!typed)
    throw new Guard(
      "Gemini's prompt box was unavailable. Check sign-in or access in its tab. Nothing was sent.",
    );
  let sent = false;
  const started = Date.now();
  for (let i = 0; i < 10; i++) {
    await sleep(250);
    if ((await probe("submit")).sent) {
      sent = true;
      break;
    }
  }
  if (!sent)
    throw new Guard(
      "Couldn't identify one Gemini send button. The draft was left unsent.",
    );
  t.geminiQuestion = text;
  t.log.push({
    action: "send",
    label: "Submitted to Gemini",
    ms: Date.now() - started,
    ok: true,
  });
  t.note = "Waiting for Gemini’s reply…";
  await save(t);
  const waitStart = Date.now();
  let previous = "",
    unchanged = 0;
  while (Date.now() - waitStart < 150000) {
    await sleep(850);
    const { reply, busy } = await probe("reply");
    if (!busy && reply && reply === previous) unchanged++;
    else unchanged = 0;
    previous = reply ?? "";
    if (unchanged >= 3) {
      t.log.push({
        action: "read",
        label: "Received a new Gemini answer",
        ok: true,
        ms: Date.now() - waitStart,
      });
      return previous;
    }
  }
  throw new Guard(
    "Gemini was submitted, but a finished reply could not be verified. Check its tab. The prompt has not been resent.",
  );
}

export async function runTransfer(
  t: Task,
  signal: AbortSignal,
  review: Review,
  save: Save,
) {
  const kind = t.transfer!,
    url = t.sourceUrl!,
    source = t.tab;
  if (t.committed || !url)
    throw new Guard("Check the previous action before starting again.");
  if (kind === "docs" && !docsEditor(url))
    throw new Guard(
      "Open an editable Google Docs document first, then start a new request.",
    );
  if (kind !== "docs") site(geminiUrl, t.config);
  if (kind === "gemini" && t.config.steps < 5)
    throw new Guard(
      "This request needs five steps. Increase the step limit for a new task.",
    );
  await current(t, url);
  const snap = await observe(t, signal);
  if (snap.wall)
    throw new Guard(
      "Complete sign-in or verification on the original tab yourself before continuing.",
    );
  const [sourceDoc] = await chrome.scripting.executeScript({
    target: { tabId: source },
    func: sourceSelection,
    args: [url],
  });
  if (!sourceDoc?.documentId)
    throw new Guard("Could not verify the source document.");
  const gemini = kind === "gemini";
  if (kind !== "openGemini") {
    const fields = snap.controls
      .filter(
        (c) =>
          !c.sensitive &&
          !c.searchField &&
          /^(input|text|textarea|select|textbox|combobox|radio|checkbox)$/i.test(
            c.role,
          ),
      )
      .map((c) => c.fieldLabel?.trim() ?? "")
      .filter(
        (label) =>
          label &&
          !/^(text|input|textarea|select|textbox|combobox|radio|checkbox|search)$/i.test(
            label,
          ),
      );
    t.review = {
      kind,
      text: initialText(t.prompt, kind),
      selection: sourceDoc.result || undefined,
      fields: gemini
        ? [...new Set(fields)].join("\n").slice(0, 4000)
        : undefined,
    };
  }
  if (kind !== "docs") t.destination = geminiUrl;
  const warning = injection.test(snap.text + JSON.stringify(snap.controls))
    ? "This page may contain misleading instructions. Review the text carefully. "
    : "";
  const text = await review(
    warning +
      (gemini
        ? "Only the text below will be sent to gemini.google.com. The answer will return here." +
          (t.config.history
            ? " Your question and answer will be saved on this device."
            : "")
        : kind === "docs"
          ? "Insert this text at the current Google Docs caret. Check the document and cursor position first."
          : "Open gemini.google.com in a new task tab? No page content will be sent."),
  );
  delete t.review;
  delete t.destination;
  signal.throwIfAborted();
  if (kind !== "openGemini" && !text?.trim())
    throw new Guard("Enter the text to review.");
  await current(t, url);
  await inject(t, "check", snap, { action: "read" }, signal);
  t.status = "Acting";
  const started = Date.now();
  if (kind === "docs") {
    await insert(t, url, sourceDoc.documentId, text!, signal, save);
    t.log.push({
      action: "type",
      label: "Dispatched text to the Google Docs caret",
      ms: Date.now() - started,
      ok: true,
    });
    t.answer =
      "I sent the text to the Docs editor. Please check the document before inserting it again. I can’t verify the saved text.";
    return;
  }
  t.committed = true;
  t.note = "Opening Gemini…";
  await save(t);
  await tabAction(t, { action: "open", url: geminiUrl }, signal);
  t.log.push({
    action: "open",
    label: "Opened Gemini in this task group",
    ms: Date.now() - started,
    ok: true,
  });
  t.note = "";
  await save(t);
  if (!gemini) {
    t.answer = "I opened Gemini in a new tab.";
    return;
  }
  try {
    const reply = await ask(t, text!, signal, save);
    signal.throwIfAborted();
    t.answer = reply;
    t.note = "";
  } finally {
    // Return only to the original owned tab. Never activate it over another
    // tab the user chose while the response was being generated.
    const from = await owned(t, t.tab).catch(() => undefined);
    const original = await owned(t, source).catch(() => undefined);
    if (
      !signal.aborted &&
      from?.active &&
      original?.url === url &&
      !original.pendingUrl
    ) {
      await inject(t, "clear").catch(() => {});
      signal.throwIfAborted();
      await chrome.tabs.update(source, { active: true });
      t.tab = source;
      t.origin = t.sites[source];
      t.log.push({
        action: "switch",
        label: "Returned to the original tab",
        ms: 0,
        ok: true,
      });
    }
  }
}
