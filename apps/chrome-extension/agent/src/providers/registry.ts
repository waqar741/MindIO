import { defaults, type Config } from "../shared/types";
export type Provider = {
  name: string;
  base: string;
  // Free plans change often. The note tells people what to check.
  kind: "local" | "free" | "trial" | "paid" | "other";
  note: string;
  keys?: string;
  model?: string;
};
export const catalog: Provider[] = [
  {
    name: "Ollama",
    base: "http://127.0.0.1:11434/v1",
    kind: "local",
    note: "Private and free. Runs on this computer.",
  },
  {
    name: "LM Studio",
    base: "http://127.0.0.1:1234/v1",
    kind: "local",
    note: "Private and free. Runs on this computer.",
  },
  {
    name: "llama.cpp",
    base: "http://127.0.0.1:8080/v1",
    kind: "local",
    note: "Private and free. Runs on this computer.",
  },
  {
    name: "Groq",
    base: "https://api.groq.com/openai/v1",
    kind: "free",
    note: "Free plan without a card. Very fast, with a low daily limit. This is not Grok by xAI.",
    keys: "https://console.groq.com/keys",
    model: "openai/gpt-oss-120b",
  },
  {
    name: "OpenRouter",
    base: "https://openrouter.ai/api/v1",
    kind: "free",
    note: "Many models with one key. Models ending in “:free” cost nothing and share a daily limit. Some free hosts may keep what you send.",
    keys: "https://openrouter.ai/settings/keys",
    model: "openrouter/free",
  },
  {
    name: "Gemini",
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    kind: "free",
    note: "Free plan with a daily limit. Google may use free requests to improve its products, so avoid private details.",
    keys: "https://aistudio.google.com/apikey",
    model: "gemini-flash-lite-latest",
  },
  {
    name: "NVIDIA NIM",
    base: "https://integrate.api.nvidia.com/v1",
    kind: "trial",
    note: "Free for testing with a developer account. Not for production work.",
    keys: "https://build.nvidia.com/settings/api-keys",
    model: "openai/gpt-oss-120b",
  },
  {
    name: "Cohere",
    base: "https://api.cohere.ai/compatibility/v1",
    kind: "trial",
    note: "Trial keys have a monthly limit and are for testing only.",
    keys: "https://dashboard.cohere.com/api-keys",
  },
  {
    name: "Cerebras",
    base: "https://api.cerebras.ai/v1",
    kind: "trial",
    note: "Very fast. A free allowance may need a card, so check your account first.",
    keys: "https://cloud.cerebras.ai",
    model: "gpt-oss-120b",
  },
  {
    name: "Hugging Face",
    base: "https://router.huggingface.co/v1",
    kind: "trial",
    note: "Small monthly credit, then paid.",
    keys: "https://huggingface.co/settings/tokens",
  },
  {
    name: "Mistral",
    base: "https://api.mistral.ai/v1",
    kind: "paid",
    note: "Paid by use. Check your account for a free allowance.",
    keys: "https://console.mistral.ai/api-keys",
  },
  {
    name: "Grok (xAI)",
    base: "https://api.x.ai/v1",
    kind: "paid",
    note: "Paid by use. This is not Groq, which has the free plan.",
    keys: "https://console.x.ai",
  },
  {
    name: "DeepSeek",
    base: "https://api.deepseek.com/v1",
    kind: "paid",
    note: "Paid by use, at low prices.",
    keys: "https://platform.deepseek.com/api_keys",
  },
  {
    name: "OpenAI",
    base: "https://api.openai.com/v1",
    kind: "paid",
    note: "Paid by use. A ChatGPT plan does not include it.",
    keys: "https://platform.openai.com/api-keys",
  },
  {
    name: "Anthropic",
    base: "https://api.anthropic.com/v1",
    kind: "paid",
    note: "Paid by use. A Claude plan does not include it.",
    keys: "https://console.anthropic.com/settings/keys",
  },
  {
    name: "Custom",
    base: "",
    kind: "other",
    note: "Any service with an OpenAI-compatible address, such as Cloudflare Workers AI or your own server.",
  },
];
export const kinds: [Provider["kind"], string][] = [
  ["local", "On this computer"],
  ["free", "Free plan"],
  ["trial", "Free trial or testing"],
  ["paid", "Paid"],
  ["other", "Other"],
];
export const providers: Record<string, string> = Object.fromEntries(
  catalog.map((p) => [p.name, p.base]),
);
export const localNames = ["Ollama", "LM Studio", "llama.cpp"];
/** Starting settings for a service. Prices are unknown until a person says. */
export function settingsFor(c: Config, provider: string, model = ""): Config {
  const p = catalog.find((x) => x.name === provider);
  return {
    ...c,
    provider,
    base: providers[provider],
    model: model || (provider === "Ollama" ? defaults.model : (p?.model ?? "")),
    free: ["free", "trial"].includes(p?.kind ?? ""),
    fallback: "",
    tools: !localNames.includes(provider),
    vision: false,
    inputRate: 0,
    outputRate: 0,
  };
}
export function baseFor(c: Config) {
  try {
    if (
      !Object.hasOwn(providers, c.provider) ||
      (c.provider !== "Custom" && providers[c.provider] !== c.base)
    )
      throw Error();
    const u = new URL(c.base);
    if (
      u.username ||
      u.password ||
      u.hash ||
      u.search ||
      !["https:", "http:"].includes(u.protocol) ||
      (u.protocol === "http:" &&
        !["localhost", "127.0.0.1"].includes(u.hostname))
    )
      throw Error();
    return u.href.replace(/\/+$/, "");
  } catch {
    throw Error("Invalid endpoint. Use HTTPS or loopback HTTP.");
  }
}
export function remote(c: Config) {
  return !["localhost", "127.0.0.1"].includes(new URL(baseFor(c)).hostname);
}
export function keyId(c: Config) {
  return "key:" + c.provider + "|" + baseFor(c);
}
// Free plans count tokens per minute, so they get the same short page
// summary that a local model does.
export const compact = (c: Config) => !remote(c) || c.free;
