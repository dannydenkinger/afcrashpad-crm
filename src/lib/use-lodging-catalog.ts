"use client";

import { useEffect, useState } from "react";
import { lodgingCatalog, type LodgingCatalog } from "./government-lodging";

let latest = lodgingCatalog;
let expires = 0;
let pending: Promise<LodgingCatalog> | undefined;

/** Public rate data only. No dates, installation, or traveler identifiers are sent. */
export function useLodgingCatalog(active = true) {
  const [catalog, setCatalog] = useState(latest);
  useEffect(() => {
    if (!active) return;
    if (Date.now() >= expires && !pending) {
      expires = Date.now() + 60_000;
      pending = fetch("https://basecrashpads.com/api/lodging-rates", {credentials:"omit", referrerPolicy:"no-referrer", signal:AbortSignal.timeout(4000)})
        .then(async response => {
          if (!response.ok) return latest;
          const next = await response.json() as LodgingCatalog;
          if (next.version === latest.version && next.revision >= latest.revision && next.nonForeign && next.aliases && next.areas && next.onBase && next.offBase) {
            latest = next;
            expires = Date.now() + 3_600_000;
          }
          return latest;
        }).catch(() => latest).finally(() => { pending = undefined; });
    }
    let mounted = true;
    (pending ?? Promise.resolve(latest)).then(data => { if (mounted) setCatalog(data); });
    return () => { mounted = false; };
  }, [active]);
  return catalog;
}
