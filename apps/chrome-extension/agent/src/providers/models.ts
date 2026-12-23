import { endpoint, request, ProviderError, chat, type Stream } from "./chat";
import type { Config } from "../shared/types";
import { getKey } from "./vault";
export async function models(c: Config) {
  const r = await request(
    endpoint(c) + "/models",
    await getKey(c),
    AbortSignal.timeout(6000),
  );
  const data = await r.json();
  if (!Array.isArray(data.data))
    throw new ProviderError("Expected an OpenAI-compatible model list.");
  return data.data
    .map((m: { id: string }) => m.id)
    .filter((id: unknown) => typeof id === "string" && id.length < 180)
    .slice(0, 300) as string[];
}
export const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((ok, fail) => {
    signal.throwIfAborted();
    const stop = () => {
      clearTimeout(timer);
      fail(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      ok();
    }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });
export const resilient =
  (stream: Stream = chat): Stream =>
  async (c, key, request, signal, delta) => {
    let cfg = c,
      q = request;
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      try {
        return await stream(cfg, key, q, signal, delta);
      } catch (e) {
        signal.throwIfAborted();
        if (!(e instanceof ProviderError) || attempt >= 2) throw e;
        if (e.message.startsWith("Unsupported") && cfg.tools) {
          cfg = { ...cfg, tools: false };
          continue;
        }
        // The same instructions are in the prompt, and the answer is checked.
        if (e.message.startsWith("Unsupported") && q.schema) {
          q = {
            ...q,
            schema: undefined,
            system:
              q.system +
              "\nReply with only a JSON object matching this schema: " +
              JSON.stringify(q.schema),
          };
          continue;
        }
        if (!e.retry) throw e;
        // Asking again at once only uses up a free plan. Wait if it is
        // short, otherwise let the caller switch service.
        if (e.status === 429 || e.status === 402) {
          if (e.daily || attempt || (e.after ?? 0) > 12000 || e.status === 402)
            throw e;
          await pause(Math.max(e.after ?? 1500, 400), signal);
          continue;
        }
        if (cfg.fallback && cfg.model !== cfg.fallback)
          cfg = { ...cfg, model: cfg.fallback };
        await pause(400 * 2 ** attempt, signal);
      }
    }
  };
