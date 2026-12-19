import type { Config } from "../shared/types";
export const providers: Record<string, string> = {
  Ollama: "http://127.0.0.1:11434/v1",
  "LM Studio": "http://127.0.0.1:1234/v1",
  "llama.cpp": "http://127.0.0.1:8080/v1",
  OpenAI: "https://api.openai.com/v1",
  Anthropic: "https://api.anthropic.com/v1",
  Gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  OpenRouter: "https://openrouter.ai/api/v1",
  Custom: "",
};
export const localNames = ["Ollama", "LM Studio", "llama.cpp"];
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
