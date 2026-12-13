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

export type ValueUpdate = { dealId: string; inquiryId: string; cents: number | null; version: string }
export function isValueUpdate(body: unknown): body is ValueUpdate {
    if (!body || typeof body !== "object") return false
    const b = body as Partial<ValueUpdate>
    return typeof b.dealId === "string" && portalKey.test(b.dealId) &&
        typeof b.inquiryId === "string" && portalKey.test(b.inquiryId) &&
        typeof b.version === "string" && sourceVersion.test(b.version) && validCents(b.cents)
}

export function valueDecision(d: Record<string, unknown>, u: ValueUpdate) {
    if (d.deletedAt || (d.workspaceId && d.workspaceId !== "afcrashpad") || linkedInquiry(d) !== u.inquiryId) return "unlinked"
    const previous = d.baseCrashpadsValueVersion
    if (typeof previous === "string" && previous > u.version) return "stale"
    const dollars = u.cents === null ? null : u.cents / 100
    return d.opportunityValue === dollars ? "matched" : "updated"
}
