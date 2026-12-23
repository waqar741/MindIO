import { baseFor } from "./registry";
import { ollama } from "./ollama";
import type { Config } from "../shared/types";
export type RequestData = {
  system: string;
  prompt: string;
  image?: string;
  history?: { role: "user" | "assistant"; content: string }[];
  maxTokens?: number;
  tool?: object;
  schema?: object;
};
export type Reply = {
  truncated?: boolean;
  text: string;
  call: string;
  input: number;
  output: number;
};
export type Stream = (
  cfg: Config,
  key: string,
  request: RequestData,
  signal: AbortSignal,
  onDelta: (text: string) => void,
) => Promise<Reply>;
export class ProviderError extends Error {
  retry: boolean;
  status = 0;
  // Milliseconds to wait, when the service says so.
  after?: number;
  daily?: boolean;
  constructor(
    message: string,
    retry = false,
    more: { status?: number; after?: number; daily?: boolean } = {},
  ) {
    super(message);
    this.retry = retry;
    Object.assign(this, more);
  }
}
/** Reads Retry-After and the reset headers that free plans send. */
export function waitFrom(headers: Headers, now = Date.now()) {
  const raw = headers.get("retry-after");
  if (raw) {
    const seconds = Number(raw);
    const ms = Number.isFinite(seconds)
      ? seconds * 1000
      : Date.parse(raw) - now;
    if (ms >= 0) return Math.min(ms, 86400000);
  }
  let longest = 0;
  for (const kind of ["requests", "tokens"]) {
    const left = headers.get("x-ratelimit-remaining-" + kind),
      reset = headers.get("x-ratelimit-reset-" + kind);
    if (left !== "0" || !reset) continue;
    let ms = 0;
    for (const [, n, unit] of reset.matchAll(/([\d.]+)(ms|s|m|h)/g))
      ms += +n * { ms: 1, s: 1000, m: 60000, h: 3600000 }[unit]!;
    longest = Math.max(longest, ms);
  }
  return longest ? Math.min(longest, 86400000) : undefined;
}
export function endpoint(c: Config) {
  try {
    return baseFor(c);
  } catch {
    throw new ProviderError("Invalid provider endpoint");
  }
}
export function problem(
  status: number,
  url = "",
  more: { after?: number; daily?: boolean } = {},
) {
  if (status === 403 && url.startsWith("http://127.0.0.1:11434/"))
    return new ProviderError(
      "Ollama blocked this extension. Open Settings → Ollama access to allow this Mind IO installation.",
    );
  if (status === 429)
    return new ProviderError(
      more.daily
        ? "This service’s daily limit is used up. Wait until it resets or choose another service."
        : "Rate limited. Wait or select another model.",
      true,
      { status, ...more },
    );
  if (status === 402)
    return new ProviderError(
      "This service needs credit. Add some in its console or choose another service.",
      true,
      { status, after: 3600000 },
    );
  if (status === 401 || status === 403)
    return new ProviderError(
      "Access denied. Check your key, site permission and server origins.",
      false,
      { status },
    );
  if (status === 413)
    return new ProviderError(
      "This request is too large for the service’s limit. Shorten it or choose another service.",
      false,
      { status },
    );
  if (status === 400 || status === 422)
    return new ProviderError(
      "Unsupported request. Check the model and tool settings.",
      false,
      { status },
    );
  return new ProviderError(
    status === 404
      ? "This model is no longer available. Choose another one from List models. (HTTP 404)"
      : "Provider returned HTTP " + status,
    status >= 500 || status === 404,
    { status },
  );
}
export async function request(
  url: string,
  key: string,
  signal: AbortSignal,
  body?: object,
) {
  try {
    const r = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: {
        ...(key ? { Authorization: "Bearer " + key } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!r.ok) {
      // Only the kind of limit is read. The text itself is never shown.
      const detail =
        r.status === 429 ? (await r.text().catch(() => "")).slice(0, 4000) : "";
      const after = waitFrom(r.headers);
      throw problem(r.status, url, {
        ...(after === undefined ? {} : { after }),
        ...(/per[ -_]?day|daily|\bRPD\b|\bTPD\b|PerDay/i.test(detail)
          ? { daily: true }
          : {}),
      });
    }
    return r;
  } catch (e) {
    signal.throwIfAborted();
    if (e instanceof ProviderError) throw e;
    throw new ProviderError(
      url.startsWith("https:") && globalThis.navigator?.onLine === false
        ? "You’re offline. Reconnect, or choose a model on this computer."
        : "Cannot connect. Check server, network, site permission and CORS.",
      true,
    );
  }
}
// These models think before they answer, and that counts as output.
const thinks = (c: Config) =>
  c.provider !== "Ollama" &&
  /gpt-oss|qwen3|deepseek-(r|reason)|magistral|grok|nemotron|glm|kimi|minimax|gemini-[3-9]|gemini-flash|openrouter\/free|(^|\/)(gpt-5|o\d)/i.test(
    c.model,
  );
export const outputLimit = (c: Config, wanted = 768) =>
  wanted + (thinks(c) ? 1500 : 0);
export const chat: Stream = async (c, key, q, signal, delta) => {
  if (c.provider === "Ollama") {
    return ollama(c, key, q, signal, delta);
  }
  const content = q.image
    ? [
        { type: "text", text: q.prompt },
        { type: "image_url", image_url: { url: q.image } },
      ]
    : q.prompt;
  const body = {
    model: c.model,
    messages: [
      {
        role: "system",
        content:
          q.system +
          (q.schema
            ? "\nReply with only a JSON object matching this schema: " +
              JSON.stringify(q.schema)
            : ""),
      },
      ...(q.history ?? []),
      { role: "user", content },
    ],
    ...(c.provider === "OpenAI"
      ? { max_completion_tokens: outputLimit(c, q.maxTokens) }
      : { max_tokens: outputLimit(c, q.maxTokens) }),
    ...(/gpt-oss/i.test(c.model) &&
    /^(Groq|Cerebras|NVIDIA NIM)$/.test(c.provider)
      ? { reasoning_effort: "low" }
      : {}),
    stream: true,
    ...(q.schema && c.provider !== "Anthropic"
      ? {
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "answer",
              strict: true,
              // Strict mode refuses length rules on several services.
              schema: JSON.parse(
                JSON.stringify(q.schema, (k, v) =>
                  /^(min|max)(Length|Items)$/.test(k) && typeof v === "number"
                    ? undefined
                    : v,
                ),
              ),
            },
          },
        }
      : {}),
    ...(c.provider === "Anthropic"
      ? {}
      : { stream_options: { include_usage: true } }),
    ...(q.tool && c.tools
      ? { tools: [{ type: "function", function: q.tool }] }
      : {}),
  };
  const r = await request(endpoint(c) + "/chat/completions", key, signal, body);
  if (!r.body) throw new ProviderError("No response body");
  return decode(
    r.body,
    delta,
    q.prompt.length +
      q.system.length +
      (q.history ?? []).reduce((n, x) => n + x.content.length, 0),
    !q.tool && !q.schema,
  );
};
export async function decode(
  stream: ReadableStream<Uint8Array>,
  delta: (text: string) => void,
  n: number,
  plainChat = false,
): Promise<Reply> {
  const reader = stream
    .pipeThrough(
      new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>,
    )
    .getReader();
  let buffer = "",
    text = "",
    call = "",
    name = "",
    input = 0,
    output = 0,
    done = false,
    truncated = false,
    ended = false,
    total = 0;
  try {
    while (!done) {
      const chunk = await reader.read();
      buffer += chunk.value ?? "";
      total += chunk.value?.length ?? 0;
      if (total > 2_000_000) throw new ProviderError("Stream too large");
      const lines = buffer.split(/\r?\n/);
      buffer = chunk.done ? "" : lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") {
          done = true;
          break;
        }
        if (!data) continue;
        const part = JSON.parse(data);
        if (part.error) {
          const code = Number(part.error.code ?? part.error.status);
          throw code >= 402
            ? problem(code)
            : new ProviderError("Provider rejected this request");
        }
        if (part.usage) {
          const { prompt_tokens, completion_tokens } = part.usage;
          if (Number.isSafeInteger(prompt_tokens) && prompt_tokens > 0)
            input = prompt_tokens;
          if (Number.isSafeInteger(completion_tokens) && completion_tokens > 0)
            output = completion_tokens;
        }
        const choice = part.choices?.[0];
        if (choice?.finish_reason === "length" && plainChat) truncated = true;
        else if (["length", "content_filter"].includes(choice?.finish_reason))
          throw new ProviderError("Incomplete model response");
        // Some services close the stream without a final marker.
        if (["stop", "tool_calls"].includes(choice?.finish_reason))
          ended = true;
        const d = choice?.delta;
        if (d?.content) {
          text += d.content;
          delta(d.content);
        }
        for (const tool of d?.tool_calls ?? []) {
          if (tool.index > 0)
            throw new ProviderError("Only one action at a time");
          name += tool.function?.name ?? "";
          call += tool.function?.arguments ?? "";
          if (tool.function?.arguments) delta(tool.function.arguments);
        }
      }
      if (chunk.done) break;
    }
    if (plainChat || !call)
      text = text.replace(/^\s*<think>[\s\S]*?<\/think>\s*/i, "");
    if (
      !(done || ended) ||
      (!text && !call) ||
      (call && (truncated || name !== "act"))
    )
      throw new ProviderError("Invalid or interrupted response");
    return {
      ...(truncated ? { truncated: true } : {}),
      text,
      call,
      input: input || Math.ceil(n / 3),
      output: output || Math.ceil((call.length + text.length) / 3),
    };
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError("Malformed stream");
  } finally {
    void reader.cancel().catch(() => {});
  }
}
