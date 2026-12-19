/**
 * Pure in-memory routing decision, with no IO, job claim, or external API.
 * Identity/ownership/revocation come from a trusted registry, never from a worker heartbeat.
 */
const token = x => typeof x === 'string' && /^[a-zA-Z0-9_.:@/-]{1,160}$/.test(x);
const uint = x => Number.isSafeInteger(x) && x >= 0;
const positive = x => uint(x) && x > 0;
const cmp = (a,b) => a === b ? 0 : a < b ? -1 : 1;
const privacyModes = new Set(['local-only', 'paired-only']);
const validTask = t => t && token(t.workspaceId) && token(t.originDeviceId) &&
  token(t.capability) && positive(t.contextTokens) && positive(t.minFreeMiB) &&
  privacyModes.has(t.privacy) && t.route &&
  ((t.route.kind === 'auto' && t.route.deviceId === undefined) ||
   (t.route.kind === 'pinned' && token(t.route.deviceId))) &&
  Array.isArray(t.modelDigests) && t.modelDigests.length > 0 &&
  t.modelDigests.every(token) && new Set(t.modelDigests).size === t.modelDigests.length;

export function decideRoute(task, devices, options) {
  const { now, maxHeartbeatAgeMs = 15_000 } = options ?? {};
  if (!validTask(task) || !uint(now) || !positive(maxHeartbeatAgeMs) || !Array.isArray(devices)) {
    return { decision: 'abstain', reason: 'invalid-task-or-state' };
  }
  if (task.privacy === 'local-only' && task.route.kind === 'pinned' &&
      task.route.deviceId !== task.originDeviceId) {
    return { decision: 'abstain', reason: 'privacy-conflicts-with-pinned-device' };
  }
  const visible = devices.filter(d => d && d.workspaceId === task.workspaceId && token(d.id));
  const unique = new Set(visible.map(d => d.id));
  if (unique.size !== visible.length) return { decision: 'abstain', reason: 'duplicate-device-identity' };
  const candidates = [];
  const blocked = {};
  function skip(reason) { blocked[reason] = (blocked[reason] ?? 0) + 1; }
  for (const d of visible) {
    const local = d.id === task.originDeviceId;
    if ((task.privacy === 'local-only' || task.route.kind === 'pinned') &&
      d.id !== (task.route.kind === 'pinned' ? task.route.deviceId : task.originDeviceId)) continue;
    // A local-only request may use the origin daemon without enrolling it as a remote worker.
    if (d.revoked !== false ||
      (local ? d.localAuthorized !== true :
       d.paired !== true || d.role !== 'worker' || d.allowRemoteJobs !== true)) {
      skip('not-authorized');continue;
    }
    const h = d.heartbeat;
    if (!h || !uint(h.at) || h.at > now || now - h.at > maxHeartbeatAgeMs) {
      skip('offline-or-stale');continue;
    }
    if (h.localBusy !== false) { skip('local-user-busy');continue; }
    if (h.thermalOk !== true || !uint(h.freeMiB) || h.freeMiB < task.minFreeMiB) {
      skip('resource-headroom');continue;
    }
    if (!uint(h.activeJobs) || !positive(h.maxJobs) || h.activeJobs >= h.maxJobs) {
      skip('no-slot');continue;
    }
    if (!Array.isArray(h.models)) { skip('no-compatible-model');continue; }
    const suitable = task.modelDigests.flatMap((digest, rank) => {
      const rows = h.models.filter(m => m?.digest === digest);
      if (rows.length !== 1) return [];
      const [m] = rows;
      if (m.ready !== true || !positive(m.maxContextTokens) ||
          m.maxContextTokens < task.contextTokens ||
          !Array.isArray(m.capabilities) || !m.capabilities.includes(task.capability)) return [];
      return [{ model: m, rank }];
    });
    if (!suitable.length) { skip('no-compatible-model');continue; }
    for (const {model, rank} of suitable) {
      candidates.push({id:d.id, digest:model.digest, rank, local, warm:model.warm === true,
        latency:uint(model.measuredLatencyMs) ? model.measuredLatencyMs : Infinity, freeMiB:h.freeMiB});
    }
  }
  candidates.sort((a,b) =>
    cmp(a.rank,b.rank) || cmp(b.warm,a.warm) || cmp(a.latency,b.latency) ||
    cmp(b.freeMiB,a.freeMiB) || cmp(a.id,b.id));
  if (!candidates.length) {
    return {decision:'queue', reason:task.route.kind === 'pinned' ? 'pinned-device-unavailable' : 'no-eligible-device',
      blocked:Object.fromEntries(Object.entries(blocked).sort(([a],[b])=>cmp(a,b)))};
  }
  const chosen = candidates[0];
  return {decision:'assign', deviceId:chosen.id, modelDigest:chosen.digest,
    transport:chosen.local ? 'loopback' : 'paired-private'};
}
