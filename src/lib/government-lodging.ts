import bundled from "./data/tdy-lodging-rates.json";

type DatedRate = [start: string, endExclusive: string, dollars: number];
type NonForeignRates = {
  from: string; to: string; summerStart: string; summerEnd: string; summer: number; winter: number;
};
export interface LodgingCatalog {
  version: number;
  revision: string;
  aliases: Record<string, string>;
  areas: Record<string, { onBase: string; zip: string }>;
  onBase: Record<string, DatedRate[]>;
  offBase: Record<string, Record<string, number[]>>;
  nonForeign: Record<string, NonForeignRates>;
}
export const lodgingCatalog = bundled as unknown as LodgingCatalog;
export type NonAStatus = "yes" | "no" | "unsure";
export type RateBasis = "on-base" | "off-base";
export type QuoteStatus = "priced" | "missing-base" | "missing-dates" | "missing-rate";
export interface GovernmentQuote {
  basis: RateBasis;
  status: QuoteStatus;
  cents: number | null;
  nights: number;
  missingNights: number;
  periods: { from: string; to: string; nightly: number | null }[];
  revision: string;
}

export function nonAvailabilityStatus(input: unknown, legacy?: unknown): NonAStatus {
  const raw = input == null || input === "" ? legacy : input;
  if (raw === true || raw === 1) return "yes";
  if (raw === false || raw === 0) return "no";
  switch (typeof raw === "string" ? raw.trim().toLowerCase() : "") {
    case "yes": case "true": case "1": return "yes";
    case "no": case "false": case "0": return "no";
    default: return "unsure";
  }
}

const dayMs = 86_400_000;
function dateValue(day: string) {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return NaN;
  const time = Date.parse(day);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day ? time : NaN;
}
function rateArea(name: string, catalog: LodgingCatalog) {
  const key = (name || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(",")[0]
    .replace(/joint base/g, "jb").replace(/space force base|air force base|sfb/g, "afb")
    .replace(/air reserve base/g, "arb").replace(/[^a-z0-9]+/g, "");
  if (!Object.hasOwn(catalog.aliases, key)) return null;
  const id = catalog.aliases[key];
  return { id, area: catalog.areas[id] ?? { onBase: id, zip: "" } };
}
function roomRate(resolved: NonNullable<ReturnType<typeof rateArea>>, basis: RateBasis, day: string, catalog: LodgingCatalog) {
  if (basis === "on-base") {
    return catalog.onBase[resolved.area.onBase]?.find(([from, to]) => from <= day && day < to)?.[2] ?? null;
  }
  const season = catalog.nonForeign[resolved.id];
  if (season) {
    if (day < season.from || day >= season.to) return null;
    const monthDay = day.slice(5);
    return season.summerStart <= monthDay && monthDay <= season.summerEnd ? season.summer : season.winter;
  }
  const month = Number(day.slice(5, 7));
  const fiscalYear = Number(day.slice(0, 4)) + (month >= 10 ? 1 : 0);
  return catalog.offBase[resolved.area.zip]?.[fiscalYear]?.[month - 1] ?? null;
}

/** Occupied calendar nights only. A single unpublished night leaves the total pending. */
export function governmentLodgingQuote(base: string, checkIn: string, checkOut: string, hasNonA: boolean, catalog = lodgingCatalog): GovernmentQuote {
  const basis = hasNonA ? "off-base" : "on-base";
  const result: GovernmentQuote = { basis, status: "missing-dates", cents: null, nights: 0, missingNights: 0, periods: [], revision: catalog.revision };
  const first = dateValue(checkIn), end = dateValue(checkOut);
  const nights = (end - first) / dayMs;
  if (!Number.isInteger(nights) || nights < 1 || nights > 3660) return result;
  result.nights = nights;
  const resolved = rateArea(base, catalog);
  if (!resolved) return { ...result, status: "missing-base", missingNights: nights };
  let cents = 0;
  for (let time = first; time < end; time += dayMs) {
    const from = new Date(time).toISOString().slice(0, 10);
    const to = new Date(time + dayMs).toISOString().slice(0, 10);
    const nightly = roomRate(resolved, basis, from, catalog);
    if (nightly === null) result.missingNights++;
    else cents += Math.round(nightly * 100);
    const last = result.periods.at(-1);
    if (last && last.nightly === nightly) last.to = to;
    else result.periods.push({ from, to, nightly });
  }
  result.status = result.missingNights ? "missing-rate" : "priced";
  result.cents = result.missingNights ? null : cents;
  return result;
}
