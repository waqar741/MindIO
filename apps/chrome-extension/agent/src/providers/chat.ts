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
  constructor(message: string, retry = false) {
    super(message);
    this.retry = retry;
  }
}
export function endpoint(c: Config) {
  try {
    return baseFor(c);
  } catch {
    throw new ProviderError("Invalid provider endpoint");
  }
}
export function problem(status: number, url = "") {
  if (status === 403 && url.startsWith("http://127.0.0.1:11434/"))
    return new ProviderError(
      "Ollama blocked this extension. Open Settings → Ollama access to allow this Mind IO installation.",
    );
  if (status === 429)
    return new ProviderError(
      "Rate limited. Wait or select another model.",
      true,
    );
  if (status === 401 || status === 403)
    return new ProviderError(
      "Access denied. Check your key, site permission and server origins.",
    );
  if (status === 400 || status === 422)
    return new ProviderError(
      "Unsupported request. Check the model and tool settings.",
    );
  return new ProviderError(
    "Provider returned HTTP " + status,
    status >= 500 || status === 404,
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
    if (!r.ok) throw problem(r.status, url);
    return r;
  } catch (e) {
    signal.throwIfAborted();
    if (e instanceof ProviderError) throw e;
    throw new ProviderError(
      "Cannot connect. Check server, network, site permission and CORS.",
      true,
    );
  }
}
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
      ? { max_completion_tokens: q.maxTokens ?? 768 }
      : { max_tokens: q.maxTokens ?? 768 }),
    stream: true,
    ...(q.schema && c.provider !== "Anthropic"
      ? {
          response_format: {
            type: "json_schema",
            json_schema: { name: "answer", strict: true, schema: q.schema },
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
        if (part.error)
          throw new ProviderError("Provider rejected this request");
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
    if (!done || (!text && !call) || (call && (truncated || name !== "act")))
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
