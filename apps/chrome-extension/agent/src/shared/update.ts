// Installed from a file, Tykdo gets no updates from Chrome. Once a day it reads
// the latest version number from its own website and says so in the panel. It
// never downloads or installs anything, and the reply can only be a number.
export const website = "https://tykdo.vercel.app";
export const updatePage = website + "/install/#update";
const hour = 3600000;
const number = /^\d{1,5}(\.\d{1,5}){1,3}$/;
export type Update = {
  // When to look again.
  next?: number;
  latest?: string;
  // The person pressed Not now for this version.
  hidden?: string;
  off?: boolean;
};
export function newer(a: string, b: string) {
  if (!number.test(a) || !number.test(b)) return false;
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 4; i++)
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}
/** The version to tell the person about, if there is one. */
export const offered = (u: Update, own: string) =>
  !u.off && u.latest && u.latest !== u.hidden && newer(u.latest, own)
    ? u.latest
    : undefined;
// A clock that was wrong must not stop the check for years.
export const due = (u: Update, now: number) =>
  !u.off && (!u.next || now >= u.next || u.next - now > 24 * hour);
export async function readUpdate(): Promise<Update> {
  const { update } = await chrome.storage.local.get("update");
  return update && typeof update === "object" ? (update as Update) : {};
}
export async function saveUpdate(part: Update) {
  const all = { ...(await readUpdate()), ...part };
  await chrome.storage.local.set({ update: all });
  return all;
}
async function latest() {
  const r = await fetch(website + "/version.json", {
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw Error("No version");
  const { version } = await r.json();
  if (typeof version !== "string" || !number.test(version))
    throw Error("No version");
  return version;
}
/** Looks once a day, or at once if asked. Quiet when it fails. */
export async function lookForUpdate(asked = false) {
  const u = await readUpdate();
  // Chrome itself updates an extension from the Web Store.
  if (
    !asked &&
    (chrome.runtime.getManifest().update_url || !due(u, Date.now()))
  )
    return { ...u, failed: false };
  try {
    const version = await latest();
    return {
      ...(await saveUpdate({
        latest: version,
        next: Date.now() + 24 * hour,
        ...(asked ? { hidden: undefined } : {}),
      })),
      failed: false,
    };
  } catch {
    return {
      ...(await saveUpdate({ next: Date.now() + hour })),
      failed: true,
    };
  }
}
