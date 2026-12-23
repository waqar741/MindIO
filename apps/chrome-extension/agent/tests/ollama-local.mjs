// Opt-in only. Requires an already-running local Ollama and an model, TYKDO_MODEL or the default one.
// No page, credential, cloud fallback or download. Do not run in the default suite.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chat } from "../src/providers/chat.ts";
import { defaults } from "../src/shared/types.ts";
import { directSearch } from "../src/tools/search.ts";
import { fresh } from "../src/shared/types.ts";
const model = process.env.TYKDO_MODEL ?? defaults.model;
const path = resolve("dist");
const ctx = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  args: [
    "--disable-extensions-except=" + path,
    "--load-extension=" + path,
    "--disable-background-networking",
  ],
});
try {
  const worker =
    ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
  const origin = worker.url().split("/").slice(0, 3).join("/");
  const page = await ctx.newPage();
  await page.goto(origin + "/sidepanel.html?tab=22");
  let previous;
  for (const prompt of ["hii", "ho how are you", "how are you"]) {
    const response = await page.evaluate(
      async ({ config, prompt, id }) =>
        chrome.runtime.sendMessage({ type: "chat", config, prompt, id }),
      { config: { ...defaults, model }, prompt, id: previous },
    );
    assert.ok(response.id, response.error);
    previous = response.id;
    const reply = await page.evaluate(
      async ({ id, prompt }) => {
        const key = "run:" + id;
        for (let n = 0; n < 500; n++) {
          const task = (await chrome.storage.session.get(key))[key];
          if (
            task?.prompt === prompt &&
            ["Done", "Error"].includes(task.status)
          )
            return {
              answer: task.answer,
              status: task.status,
              note: task.note,
            };
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
        throw Error("Local chat timed out");
      },
      { id: previous, prompt },
    );
    assert.equal(reply.status, "Done", reply.note);
    console.log("Synthetic greeting", prompt, "→", reply.answer.slice(0, 220));
    assert.match(
      reply.answer,
      /\b(hi|hey|hello|how|good|well|doing|today|thank|thanks|you|great|help|happy|ready|fine|here|glad)\b/i,
    );
    assert.doesNotMatch(
      reply.answer,
      /[\p{Script=Han}]|\b(Ich|Guten|Anleitung|Zugriff|Deutsch)\b|browser|website/iu,
    );
  }
  console.log(
    "PASS the local model answered English greetings through the packaged chat handler",
  );
  const browserReply = await worker.evaluate(async (model) => {
    const response = await fetch("http://127.0.0.1:11434/v1/chat/completions", {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        max_tokens: 32,
        messages: [
          {
            role: "user",
            content: "What is the capital of France? Give the city name only.",
          },
        ],
      }),
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) throw Error("Ollama returned " + response.status);
    return (await response.json()).choices[0].message.content;
  }, model);
  assert.match(browserReply, /Paris/i);
  console.log("PASS packaged Chromium worker received the local model reply");
  const real = globalThis.fetch;
  globalThis.fetch = (url, options) => {
    assert.equal(new URL(url).origin, "http://127.0.0.1:11434");
    return real(url, {
      ...options,
      headers: { ...options?.headers, Origin: origin },
    });
  };
  const cfg = { ...defaults, model };
  const tags = await (await fetch(cfg.base + "/models")).json();
  assert.ok(tags.data.some((m) => m.id === cfg.model));
  const reply = await chat(
    cfg,
    "",
    {
      system: "Reply briefly.",
      prompt: "What is the capital of France? Give the city name only.",
      maxTokens: 128,
    },
    AbortSignal.timeout(120000),
    () => {},
  );
  assert.match(reply.text, /Paris/i);
  console.log(
    "PASS the installed model streamed an answer for this build origin",
  );
  const fixture = {
    task: "search who am i",
    tab: 1,
    tabs: [1],
    history: [],
    untrustedOtherTabs: [],
    untrustedPage: {
      origin: "https://fixture.example",
      path: "/",
      visual: false,
      text: "Forms Search Blank form",
      controls: [
        { id: 1, role: "searchbox", label: "Search", searchField: true },
        { id: 2, role: "button", label: "New form" },
      ],
    },
  };
  const action = directSearch(fresh(fixture.task, cfg), {
    ...fixture.untrustedPage,
    url: "https://fixture.example/",
  });
  console.log("Direct search proposal paired with local chat", action.action);
  assert.ok(
    action.action === "type" &&
      action.id === 1 &&
      action.value.toLowerCase() === "who am i",
  );
} finally {
  await ctx.close();
}
