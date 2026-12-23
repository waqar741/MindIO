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
        if (cfg.fallback && cfg.model !== cfg.fallback)
          cfg = { ...cfg, model: cfg.fallback };
        await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
      }
    }
  };
