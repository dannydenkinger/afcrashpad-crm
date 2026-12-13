const portalKey = /^[a-zA-Z0-9_-]{1,150}$/
const sourceVersion = /^\d{12}:\d{9}$/
export const validCents = (v: unknown): v is number | null =>
    v === null || (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 365000000)

export function linkedInquiry(d: Record<string, unknown>): string {
    if (d.utmSource !== "basecrashpads-portal") return ""
    const direct = d.portalInquiryId || d.portal_inquiry_id
    if (typeof direct === "string" && portalKey.test(direct)) return direct
    return /(?:^|\n)(?:Notes:\s*)?Portal inquiry ([\w-]{1,150}) · non-A:/i.exec(String(d.notes || ""))?.[1] || ""
}

type Valuation = Pick<import("./government-lodging").GovernmentQuote, "basis"|"status"|"nights"|"missingNights"|"revision">
export type ValueUpdate = { dealId: string; inquiryId: string; cents: number | null; version: string;
    nonAStatus?: "yes"|"no"|"unsure"; lodgingValuation?: Valuation }

function validValuation(update: Partial<ValueUpdate>) {
    const v = update.lodgingValuation
    if (v === undefined) return update.nonAStatus === undefined
    return v && ["yes","no","unsure"].includes(String(update.nonAStatus)) &&
        v.basis === (update.nonAStatus === "yes" ? "off-base" : "on-base") &&
        ["priced","missing-base","missing-dates","missing-rate"].includes(v.status) &&
        (v.status === "priced") === (update.cents != null) && /^\d{4}-\d{2}-\d{2}$/.test(v.revision) &&
        Number.isInteger(v.nights) && v.nights >= 0 && v.nights <= 3660 &&
        Number.isInteger(v.missingNights) && v.missingNights >= 0 && v.missingNights <= v.nights
}
export function isValueUpdate(body: unknown): body is ValueUpdate {
    if (!body || typeof body !== "object") return false
    const b = body as Partial<ValueUpdate>
    return typeof b.dealId === "string" && portalKey.test(b.dealId) &&
        typeof b.inquiryId === "string" && portalKey.test(b.inquiryId) &&
        typeof b.version === "string" && sourceVersion.test(b.version) && validCents(b.cents) && !!validValuation(b)
}

export function valueDecision(d: Record<string, unknown>, u: ValueUpdate) {
    if (d.deletedAt || (d.workspaceId && d.workspaceId !== "afcrashpad") || linkedInquiry(d) !== u.inquiryId) return "unlinked"
    const previous = d.baseCrashpadsValueVersion
    if (typeof previous === "string" && previous > u.version) return "stale"
    const dollars = u.cents === null ? null : u.cents / 100
    return d.opportunityValue === dollars ? "matched" : "updated"
}
