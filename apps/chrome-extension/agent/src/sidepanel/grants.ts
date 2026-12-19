// Keep a cache of actual host grants. A temporary activeTab grant is not a
// persistent site grant. Only request missing patterns from a user gesture.
const known = new Set<string>();
chrome.permissions.onAdded.addListener((p) =>
  p.origins?.forEach((origin) => known.add(origin)),
);
chrome.permissions.onRemoved.addListener((p) =>
  p.origins?.forEach((origin) => known.delete(origin)),
);
void chrome.permissions
  .getAll()
  .then((p) => p.origins?.forEach((origin) => known.add(origin)));
export async function ensureSites(origins: string[]) {
  const missing = [...new Set(origins)].filter((o) => !known.has(o));
  if (!missing.length) return true;
  if (!(await chrome.permissions.request({ origins: missing }))) return false;
  missing.forEach((x) => known.add(x));
  return true;
}
