import { governmentLodgingQuote, lodgingCatalog, nonAvailabilityStatus, type LodgingCatalog } from "./government-lodging";

const source = "https://basecrashpads.com/api/lodging-rates";
let current = lodgingCatalog;
let refreshAfter = 0;
let loading: Promise<LodgingCatalog> | undefined;

async function refreshCatalog() {
  try {
    const response = await fetch(source, {next:{revalidate:3600}, signal:AbortSignal.timeout(3000)});
    if (response.ok) {
      const catalog = await response.json() as LodgingCatalog;
      if (catalog.version === current.version && catalog.revision >= current.revision && catalog.onBase?.keeslerafb?.length &&
          catalog.areas?.["creech-afb"] && catalog.offBase?.["39534"] && catalog.aliases && catalog.nonForeign) {
        current = catalog;
        refreshAfter = Date.now() + 3_600_000;
      }
    }
  } catch { /* The last published catalog also works offline. */ }
  return current;
}
export function latestLodgingCatalog(): Promise<LodgingCatalog> {
  if (loading) return loading;
  if (Date.now() < refreshAfter) return Promise.resolve(current);
  refreshAfter = Date.now() + 60_000;
  loading = refreshCatalog().finally(() => { loading = undefined; });
  return loading;
}
export function stayDay(value: unknown): string {
  if (typeof value === "string") return value.slice(0, 10);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") return stayDay(value.toDate());
  return "";
}
export function formNonAStatus(fields: Record<string, unknown>) {
  const answer = fields.nonAStatus ?? fields.non_a_status ?? fields.nonAvailabilityStatus ?? fields.non_a ?? fields.nonA ??
    fields.hasNonA ?? fields.non_availability ?? fields.nonAvailability ?? fields.hasNonAvailability ?? fields.non_availability_letter;
  if (answer !== undefined && answer !== null && answer !== "") return nonAvailabilityStatus(answer);
  const accommodations = fields.special_accommodations ?? fields.specialAccommodation ?? fields.special_accommodation;
  const selected = Array.isArray(accommodations) ? accommodations : [accommodations];
  const letter = selected.some(value => typeof value === "string" && /^(?:non[- ]a(?: letter)?|non[- ]availability (?:letter|certificate))$/i.test(value.trim()));
  return letter ? "yes" : "unsure";
}

export async function priceLodging(base: string, start: unknown, end: unknown, response: unknown) {
  const nonAStatus = nonAvailabilityStatus(response);
  const quote = governmentLodgingQuote(base, stayDay(start), stayDay(end), nonAStatus === "yes", await latestLodgingCatalog());
  const { basis, status, nights, missingNights, revision } = quote;
  return { nonAStatus, lodgingValuation:{basis, status, nights, missingNights, revision},
    opportunityValue:quote.cents === null ? null : quote.cents / 100 };
}
