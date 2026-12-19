/** Executed by chrome.scripting in the extension's isolated world. */
export function sourceSelection(url: string) {
  if (location.href !== url) return "";
  const active = document.activeElement;
  if (active?.matches("input,textarea,select,[contenteditable=true]"))
    return "";
  return window.getSelection()?.toString().trim().slice(0, 6000) ?? "";
}
export function docsTarget(url: string) {
  if (location.href !== url || location.origin !== "https://docs.google.com")
    return false;
  const frame = document.activeElement;
  if (
    !(frame instanceof HTMLIFrameElement) ||
    !frame.matches(".docs-texteventtarget-iframe")
  )
    return false;
  const doc = frame.contentDocument;
  const el = doc?.activeElement;
  if (
    !doc ||
    !el ||
    el.matches("input,textarea,select") ||
    (!(el as HTMLElement).isContentEditable && doc.designMode !== "on")
  )
    return false;
  if (doc.getSelection()?.isCollapsed === false) return false;
  return !Array.from(
    document.querySelectorAll(
      ".kix-selection-overlay,[role=dialog][aria-modal=true]",
    ),
  ).some(
    (el) =>
      el.getBoundingClientRect().width > 1 &&
      el.getBoundingClientRect().height > 1,
  );
}
export type GeminiProbe = {
  error?: string;
  editor?: number;
  sent?: boolean;
  reply?: string;
  busy?: boolean;
};
export function geminiPage(
  mode: "editor" | "submit" | "reply",
  prompt: string,
  task: string,
): GeminiProbe {
  const state = (
    globalThis as typeof globalThis & {
      mindIO?: {
        owner: string;
        stopped: boolean;
        entries: Map<number, { el: HTMLElement }>;
      };
    }
  ).mindIO;
  if (
    !state ||
    state.owner !== task ||
    state.stopped ||
    location.origin !== "https://gemini.google.com" ||
    !/^\/(?:u\/\d+\/)?app(?:\/|$)/.test(location.pathname)
  )
    return {
      error: "Gemini changed pages. Check its tab before trying again.",
    };
  const visible = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      getComputedStyle(el).visibility !== "hidden" &&
      !el.closest("[hidden],[aria-hidden=true],[inert]")
    );
  };
  const find = (selector: string) =>
    Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
      visible,
    );
  const clean = (text: string) =>
    text
      .replace(/\r\n?/g, "\n")
      .replace(/\u00a0/g, " ")
      .replace(/\u200b/g, "")
      .trim();
  if (
    find(
      'input[type=password],iframe[title*="captcha" i],[role=dialog][aria-modal=true]',
    ).length
  )
    return {
      error:
        "Finish the sign-in or dialog in Gemini yourself. No automatic retry.",
    };
  const replies = find(
    "model-response, [data-message-author-role=model], [data-message-author-role=assistant], message-content.model-response-text",
  );
  const questions = find("user-query, [data-message-author-role=user]");
  if (mode === "reply") {
    if (questions.length > 1)
      return {
        error:
          "Another question appeared in Gemini. Check that conversation directly.",
      };
    const question =
      questions[0]?.querySelector<HTMLElement>(".query-text, .query-content") ??
      questions[0];
    if (
      !question ||
      clean(question.innerText).replace(/\s+/g, " ") !==
        clean(prompt).replace(/\s+/g, " ")
    )
      return {};
    const response = replies.at(-1);
    if (
      !response ||
      !(
        question.compareDocumentPosition(response) &
        Node.DOCUMENT_POSITION_FOLLOWING
      )
    )
      return {};
    const answer =
      response.querySelector<HTMLElement>(
        "message-content, .model-response-text, .markdown",
      ) ?? response;
    const busy = !!find(
      'button[aria-label*="stop" i],.stop-button, [aria-busy=true],.loading-indicator',
    ).length;
    return { reply: clean(answer.innerText).slice(0, 24000), busy };
  }
  if (
    !/^\/(?:u\/\d+\/)?app\/?$/.test(location.pathname) ||
    replies.length ||
    questions.length
  )
    return {
      error: "Gemini did not open a fresh chat. Nothing was submitted.",
    };
  const editors = find(
    'rich-textarea [contenteditable=true], [contenteditable=true].ql-editor, [contenteditable=true][role=textbox], textarea[aria-label*="prompt" i]',
  );
  if (editors.length > 1)
    return {
      error: "Several Gemini editors are visible. Nothing was submitted.",
    };
  const editor = editors[0];
  if (!editor) return {};
  const text = clean(
    editor instanceof HTMLTextAreaElement ? editor.value : editor.innerText,
  );
  if (mode === "editor") {
    if (text)
      return {
        error:
          "The Gemini prompt already has content. Nothing was overwritten.",
      };
    const entry = [...state.entries].find(([, v]) => v.el === editor);
    return { editor: entry?.[0] };
  }
  // Chromium represents an empty editable line as <div><br></div>.
  // innerText counts both the block boundary and the placeholder break.
  // Reconstruct plain editor lines without loosening word/space checks.
  const lines: string[] = [];
  if (!(editor instanceof HTMLTextAreaElement)) {
    for (const child of editor.childNodes) {
      if (child instanceof HTMLElement && child.matches("div,p")) {
        lines.push(child.innerHTML === "<br>" ? "" : child.innerText);
      } else if (child.nodeType === Node.TEXT_NODE && lines.length === 0) {
        lines.push(child.textContent ?? "");
      } else {
        lines.length = 0;
        break;
      }
    }
  }
  if (text !== clean(prompt) && clean(lines.join("\n")) !== clean(prompt))
    return {
      error:
        "The Gemini draft differs from your approval. Nothing was submitted.",
    };
  const send = find(
    'button[aria-label="Send message" i],button[aria-label="Send" i],button[aria-label="Submit" i],button.send-button,button[data-test-id="send-button"]',
  ).filter(
    (el) =>
      !el.matches(":disabled,[aria-disabled=true]") &&
      !/stop|cancel|share|feedback/i.test(el.getAttribute("aria-label") ?? ""),
  );
  if (send.length !== 1) return {};
  send[0].click();
  return { sent: true };
}
