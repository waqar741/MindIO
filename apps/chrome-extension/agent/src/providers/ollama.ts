import {
  endpoint,
  request,
  ProviderError,
  type Reply,
  type Stream,
} from "./chat";
import type { Config } from "../shared/types";
// Ollama's own API. Its OpenAI-compatible route ignores the context size, so
// a long page could be cut without any warning.
export const KEEP = "30m";
const root = (c: Config) => endpoint(c).replace(/\/v1$/, "");
// Some models think in prose first, even with thinking off, and use up the
// whole answer. Saying it in words as well as in the schema prevents that.
function inJson(format: object) {
  const keys = Object.keys(
    (format as { properties?: object }).properties ?? {},
  );
  return (
    "\nReply with only a JSON object" +
    (keys.length && keys.length <= 6 ? " with " + keys.join(", ") : "") +
    "."
  );
}
export const ollama: Stream = async (c, key, q, signal, delta) => {
  const format = q.schema ?? (q.tool as { parameters?: object })?.parameters;
  const r = await request(root(c) + "/api/chat", key, signal, {
    model: c.model,
    messages: [
      { role: "system", content: q.system + (format ? inJson(format) : "") },
      ...(q.history ?? []),
      {
        role: "user",
        content: q.prompt,
        ...(q.image ? { images: [q.image.replace(/^data:[^,]*,/, "")] } : {}),
      },
    ],
    stream: true,
    think: false,
    keep_alive: KEEP,
    ...(format ? { format } : {}),
    options: {
      num_ctx: c.context,
      num_predict: q.maxTokens ?? 768,
      temperature: format ? 0 : 0.2,
    },
  });
  if (!r.body) throw new ProviderError("No response body");
  return decodeLines(r.body, delta, !format);
};
export async function decodeLines(
  stream: ReadableStream<Uint8Array>,
  delta: (text: string) => void,
  plainChat = false,
): Promise<Reply> {
  const reader = stream
    .pipeThrough(
      new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>,
    )
    .getReader();
  let buffer = "",
    text = "",
    thought = false,
    total = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      buffer += chunk.value ?? "";
      total += chunk.value?.length ?? 0;
      if (total > 4_000_000) throw new ProviderError("Stream too large");
      const lines = buffer.split("\n");
      buffer = chunk.done ? "" : lines.pop()!;
      for (const line of lines) {
        if (!line.trim()) continue;
        const part = JSON.parse(line);
        if (part.error)
          throw new ProviderError("Ollama could not run this model");
        if (part.message?.thinking) thought = true;
        const piece = part.message?.content;
        if (piece) {
          text += piece;
          delta(piece);
        }
        if (!part.done) continue;
        const truncated = part.done_reason === "length";
        if (!text && thought)
          throw new ProviderError(
            "This model used its whole answer for thinking. Choose an instruct model, such as qwen3:4b-instruct.",
          );
        if (!text || (truncated && !plainChat))
          throw new ProviderError("Incomplete model response");
        return {
          ...(truncated ? { truncated } : {}),
          text,
          call: "",
          input: part.prompt_eval_count || 0,
          output: part.eval_count || 0,
        };
      }
      if (chunk.done) break;
    }
    throw new ProviderError("Invalid or interrupted response");
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError("Malformed stream");
  } finally {
    void reader.cancel().catch(() => {});
  }
}
// Loads the model while the person is still typing. Sends no text.
export async function warm(c: Config, signal: AbortSignal) {
  await request(root(c) + "/api/generate", "", signal, {
    model: c.model,
    keep_alive: KEEP,
    options: { num_ctx: c.context },
  });
}
/** Frees the memory of a model this panel no longer uses. */
export async function unload(c: Config) {
  await request(root(c) + "/api/generate", "", AbortSignal.timeout(5000), {
    model: c.model,
    keep_alive: 0,
  });
}
/** A plain warning when a model may not fit in the memory that is free. */
export async function room(c: Config, free: number) {
  const signal = AbortSignal.timeout(4000);
  type List = { models?: { name: string; size: number }[] };
  const get = async (path: string) =>
    ((await (await request(root(c) + path, "", signal)).json()) as List)
      .models ?? [];
  const name = (x: { name: string }) =>
    x.name === c.model || x.name === c.model + ":latest";
  if ((await get("/api/ps")).some(name)) return "";
  const size = (await get("/api/tags")).find(name)?.size;
  if (!size) return "";
  // Working memory for the context comes on top of the model file.
  const need = size * 1.15 + c.context * 80_000;
  const gb = (n: number) => (n / 1073741824).toFixed(1) + " GB";
  return need > free
    ? "Low memory: " +
        gb(free) +
        " is free and this model needs about " +
        gb(need) +
        ". Close some tabs or choose a smaller model."
    : "";
}
