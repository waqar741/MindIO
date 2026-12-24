import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Config } from "../shared/types";
import {
  cooldowns,
  forget,
  serviceId,
  services,
  span,
  usage,
  type Service,
} from "../providers/failover";
/** Online services this person saved, and how each is doing today. */
export function Services({
  version,
  pick,
}: {
  version: number;
  pick: (part: Partial<Config>) => void;
}) {
  const [list, load] = useState<Service[]>([]),
    [resting, rest] = useState<Record<string, { until: number }>>({}),
    [count, set] = useState<Record<string, number>>({});
  const refresh = async () => {
    load(await services());
    rest(await cooldowns());
    set((await usage()).count);
  };
  useEffect(() => void refresh(), [version]);
  if (!list.length)
    return (
      <small>
        Choose an online service under Model and save it. It then appears here.
        Add two or more and Tykdo can move to the next one when a free limit
        runs out.
      </small>
    );
  return (
    <>
      {list.map((s) => {
        const id = serviceId(s),
          wait = (resting[id]?.until ?? 0) - Date.now();
        return (
          <div className="row memoryRow" key={id}>
            <button className="grow entry" onClick={() => pick(s)}>
              <span className="truncate">
                {s.provider} · {s.model}
              </span>
              <small>
                {(count[id] ?? 0) +
                  (count[id] === 1 ? " request today" : " requests today")}
                {wait > 0 ? " · at its limit for " + span(wait) : ""}
              </small>
            </button>
            <button
              aria-label={"Remove " + s.provider + " " + s.model}
              onClick={() => void forget(id).then(refresh)}
            >
              <X />
            </button>
          </div>
        );
      })}
    </>
  );
}
