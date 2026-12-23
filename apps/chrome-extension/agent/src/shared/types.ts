export const languages = [
  "English",
  "Auto",
  "Hindi",
  "Urdu",
  "Bengali",
  "Arabic",
  "Spanish",
  "French",
  "Portuguese",
  "German",
  "Chinese",
  "Japanese",
] as const;
export const defaults = {
  language: "English",
  provider: "Ollama",
  base: "http://127.0.0.1:11434/v1",
  model: "qwen3:4b-instruct",
  fallback: "",
  tools: false,
  vision: false,
  context: 8192,
  history: true,
  free: false,
  inputRate: 0,
  outputRate: 0,
  limit: 0.5,
  steps: 16,
  speed: "Normal",
  theme: "Dark",
  effort: 2,
  allow: "",
  block: "",
  trusted: true,
};
export type Config = typeof defaults;
export type Upload = { name: string; type: string; data: string };
export type Step = {
  action: string;
  label: string;
  ms: number;
  ok: boolean;
  shot?: string;
};
export type Turn = {
  role: "user" | "assistant";
  content: string;
  file?: string;
};
export type ChatFile = { name: string; text: string };
export type Task = {
  parentId?: string;
  review?: import("../tools/transfer").Review;
  form?: import("../tools/form").FormReview;
  transfer?: import("../tools/transfer").TransferKind;
  committed?: boolean;
  sourceUrl?: string;
  geminiQuestion?: string;
  clickFrom?: string;
  search?: { id: number; query: string; url: string; label: string };
  chat?: boolean;
  truncated?: boolean;
  turns?: Turn[];
  fileName?: string;
  id: string;
  title: string;
  prompt: string;
  config: Config;
  started: number;
  end?: number;
  status:
    "Thinking" | "Acting" | "Waiting" | "Paused" | "Done" | "Stopped" | "Error";
  note: string;
  answer: string;
  log: Step[];
  input: number;
  output: number;
  cost: number;
  inference: number;
  approval?: string;
  upload?: boolean;
  destination?: string;
  sites: Record<number, string>;
  tab: number;
  group: number;
  tabs: number[];
  opened: number[];
  origin: string;
  round: number;
  demo: boolean;
};
export function fresh(
  prompt: string,
  config: Config,
  tab = -1,
  origin = "",
  demo = false,
): Task {
  return {
    id: crypto.randomUUID(),
    title: prompt.slice(0, 42),
    prompt,
    config,
    started: Date.now(),
    status: "Thinking",
    note: "",
    answer: "",
    log: [],
    input: 0,
    output: 0,
    cost: 0,
    inference: 0,
    tab,
    sites: { [tab]: origin },
    group: -1,
    tabs: [tab],
    opened: [],
    origin,
    round: 0,
    demo,
  };
}
export const finished = (t: Task) =>
  ["Done", "Stopped", "Error"].includes(t.status);
export function pattern(url: string) {
  const { protocol, hostname } = new URL(url);
  return protocol + "//" + hostname + "/*";
}
