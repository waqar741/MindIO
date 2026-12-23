import type { Config } from "../shared/types";
import { pattern } from "../shared/types";
import {
  chat,
  ProviderError,
  type Reply,
  type RequestData,
  type Stream,
} from "./chat";
import { pause, resilient } from "./models";
import { remote } from "./registry";
import { getKey } from "./vault";
// An online service the person saved, with the settings needed to use it.
export type Service = Pick<
  Config,
  | "provider"
  | "base"
  | "model"
  | "free"
  | "inputRate"
  | "outputRate"
  | "tools"
  | "context"
>;
type Cooldown = { until: number; why: string };
export const serviceId = (s: Pick<Config, "provider" | "base" | "model">) =>
  s.provider + "|" + s.base + "|" + s.model;
const read = async <T>(key: string, empty: T) =>
  ((await chrome.storage.local.get(key))[key] as T | undefined) ?? empty;
export const services = () => read<Service[]>("services", []);
export async function remember(c: Config) {
  if (!remote(c)) return;
  const { provider, base, model, free, inputRate, outputRate, tools, context } =
    c;
  const next: Service = {
    provider,
    base,
    model,
    free,
    inputRate,
    outputRate,
    tools,
    context,
  };
  const list = await services();
  const at = list.findIndex((s) => serviceId(s) === serviceId(next));
  if (at < 0) list.push(next);
  else list[at] = next;
  await chrome.storage.local.set({ services: list.slice(-12) });
}
export async function forget(id: string) {
  await chrome.storage.local.set({
    services: (await services()).filter((s) => serviceId(s) !== id),
  });
}
export const cooldowns = () => read<Record<string, Cooldown>>("cooldowns", {});
/** Free daily limits reset at midnight UTC on most services. */
export const tomorrow = (now = Date.now()) =>
  Math.floor(now / 86400000) * 86400000 + 86400000;
export function restUntil(e: ProviderError, now = Date.now()) {
  if (e.after !== undefined && e.after > 60000) return now + e.after;
  if (e.daily) return tomorrow(now);
  if (e.status === 404) return now + 3600000;
  return now + Math.max(e.after ?? 0, e.status === 429 ? 60000 : 30000);
}
async function rest(c: Config, e: ProviderError) {
  const now = Date.now();
  const all = Object.fromEntries(
    Object.entries(await cooldowns()).filter(([, v]) => v.until > now),
  );
  all[serviceId(c)] = { until: restUntil(e, now), why: e.message };
  await chrome.storage.local.set({ cooldowns: all });
}
/** A service that has just answered has no reason to rest. */
export async function wake(c: Config) {
  const all = await cooldowns();
  delete all[serviceId(c)];
  await chrome.storage.local.set({ cooldowns: all });
}
type Usage = { day: string; count: Record<string, number> };
const day = () => new Date().toISOString().slice(0, 10);
export async function usage() {
  const u = await read<Usage>("usage", { day: day(), count: {} });
  return u.day === day() ? u : { day: day(), count: {} };
}
async function count(c: Config) {
  const u = await usage();
  u.count[serviceId(c)] = (u.count[serviceId(c)] ?? 0) + 1;
  await chrome.storage.local.set({ usage: u });
}
/**
 * The chosen service first, then the ones saved as backups. Work that starts
 * on this computer never moves online.
 */
export async function route(c: Config) {
  if (!c.backup || !remote(c)) return [c];
  const list = [c];
  for (const s of await services()) {
    const next = { ...c, ...s, fallback: "" };
    if (serviceId(next) === serviceId(c)) continue;
    const allowed = await chrome.permissions.contains({
      origins: [pattern(next.base)],
    });
    if (allowed) list.push(next);
  }
  return list;
}
export type Routed = Reply & { config: Config };
type Options = {
  signal: AbortSignal;
  timeout: number;
  onDelta?: (text: string) => void;
  /** Called before another service starts, so partial text can be cleared. */
  onSwitch?: (next: Config) => void;
  affordable?: (c: Config) => boolean;
  stream?: Stream;
};
export async function ask(
  c: Config,
  q: RequestData,
  { signal, timeout, onDelta, onSwitch, affordable, stream = chat }: Options,
): Promise<Routed> {
  const list = await route(c);
  const online = remote(c);
  let last: unknown;
  for (const [i, cfg] of list.entries()) {
    signal.throwIfAborted();
    const more = i < list.length - 1;
    if (i && affordable && !affordable(cfg)) continue;
    if (online) {
      const wait =
        ((await cooldowns())[serviceId(cfg)]?.until ?? 0) - Date.now();
      // A short rest is worth waiting for when nothing else is available.
      if (wait > 0 && (more || wait > 65000 || last)) {
        last ??= new ProviderError(
          cfg.provider +
            " has reached its limit. Try again in " +
            span(wait) +
            ", or save another service in Settings.",
          true,
          { status: 429 },
        );
        continue;
      }
      if (wait > 0) await pause(wait, signal);
    }
    let key = "";
    try {
      key = await getKey(cfg);
    } catch (e) {
      if (!i) throw e;
      continue; // A locked backup key is skipped.
    }
    if (i) onSwitch?.(cfg);
    const limit = AbortSignal.timeout(timeout);
    try {
      const r = await resilient(stream)(
        cfg,
        key,
        q,
        AbortSignal.any([signal, limit]),
        (text) => onDelta?.(text),
      );
      if (online) await count(cfg);
      return { ...r, config: cfg };
    } catch (e) {
      signal.throwIfAborted();
      last = e;
      const slow = limit.aborted;
      const worth =
        slow || (e instanceof ProviderError && (e.retry || e.status === 413));
      if (!online || !worth) throw e;
      await rest(
        cfg,
        e instanceof ProviderError ? e : new ProviderError("Too slow", true),
      );
    }
  }
  throw last ?? new ProviderError("No service is available.", true);
}
export function span(ms: number) {
  const minutes = Math.ceil(ms / 60000);
  return minutes < 60
    ? minutes + (minutes === 1 ? " minute" : " minutes")
    : Math.round(minutes / 60) + (minutes < 90 ? " hour" : " hours");
}
