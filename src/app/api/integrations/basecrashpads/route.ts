import { OAuth2Client } from "google-auth-library"
import { FieldPath, Timestamp } from "firebase-admin/firestore"
import { adminDb } from "@/lib/firebase-admin"
import { isValueUpdate, valueDecision } from "@/lib/base-crashpads-value"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const audience = "https://afcrashpad-crm.vercel.app/api/integrations/basecrashpads"
const reader = "firebase-adminsdk-fbsvc@base-crashpads.iam.gserviceaccount.com"
const verifier = new OAuth2Client()
const financialFields = {
    opportunities: ["name", "militaryBase", "status", "source", "utmSource", "portalInquiryId", "portal_inquiry_id", "notes", "opportunityValue", "recordedBookedValue", "lodgingValuation", "nonAStatus", "estimatedProfit", "expenses", "stayStartDate", "stayEndDate", "pipelineStageId", "revenueStatus", "paymentStatus", "collectedAmount", "collectedDate", "createdAt"],
    expenses: ["description", "amount", "category", "date", "createdAt", "opportunityId"],
    commissions: ["agentName", "dealName", "opportunityId", "dealValue", "commissionRate", "commissionAmount", "status", "earnedAt", "paidAt", "createdAt"],
    referrals: ["referrerName", "referredName", "referredOpportunityId", "dealValue", "payoutAmount", "status", "payoutPaidAt", "convertedAt", "createdAt"],
    payments: ["amount", "method", "date", "createdAt"],
    stages: ["name", "probability"],
}
type Source = keyof typeof financialFields
const own = (d: FirebaseFirestore.DocumentData) => !d.workspaceId || d.workspaceId === "afcrashpad"
const safeId = (s: string) => s.length > 0 && s.length <= 1500 && !s.includes("/") && ![".", ".."].includes(s)
const clean = (v: unknown) => typeof v === "string" ? v.trim() : ""
function iso(v: unknown): string {
    if (v instanceof Timestamp) return v.toDate().toISOString()
    return v instanceof Date ? v.toISOString() : clean(v)
}
function portalId(d: FirebaseFirestore.DocumentData) {
    return clean(d.portalInquiryId || d.portal_inquiry_id) || /(?:^|\n)(?:Notes:\s*)?Portal inquiry ([a-zA-Z0-9_-]+) · non-A:/i.exec(clean(d.notes))?.[1] || ""
}
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: {"Cache-Control": "private, no-store"} })
async function authorized(req: Request) {
    const bearer = req.headers.get("authorization")?.match(/^Bearer ([\w.-]+)$/)?.[1]
    if (!bearer) return false
    try {
        const payload = (await verifier.verifyIdToken({ idToken: bearer, audience })).getPayload()
        return payload?.email_verified === true && payload.email === reader
    } catch { return false }
}
async function readFinance(source: Source, cursor: string) {
    const grouped = source === "payments" || source === "stages"
    let query: FirebaseFirestore.Query = grouped ? adminDb.collectionGroup(source) : adminDb.collection(source)
    query = query.select(...financialFields[source], "workspaceId", "deletedAt").orderBy(FieldPath.documentId())
    if (cursor) {
        const parts = cursor.split("/")
        if (grouped ? parts.length % 2 !== 0 || parts.at(-2) !== source || !parts.every(safeId) : !safeId(cursor)) return json({error:"Invalid cursor"}, 400)
        query = query.startAfter(grouped ? adminDb.doc(cursor) : cursor)
    }
    const size = 160
    const result = await query.limit(size).get()
    let docs = result.docs.filter(doc => own(doc.data()) && !doc.get("deletedAt"))
    if (grouped) {
        const parent = source === "payments" ? "opportunities" : "pipelines"
        docs = docs.filter(doc => doc.ref.path.split("/").length === 4 && doc.ref.path.startsWith(parent+"/"))
        const refs = [...new Map(docs.map(d => [d.ref.parent.parent!.path, d.ref.parent.parent!])).values()]
        const parents = refs.length ? await adminDb.getAll(...refs, {fieldMask:["workspaceId", "deletedAt"]}) : []
        const allowed = new Set(parents.filter(d => d.exists && own(d.data()!) && !d.get("deletedAt")).map(d => d.ref.path))
        docs = docs.filter(d => allowed.has(d.ref.parent.parent!.path))
    }
    const rows = docs.map(doc => {
        const d = doc.data()
        const fields = Object.fromEntries(financialFields[source].filter(key => key !== "notes" && d[key] != null).map(key => [key, d[key] instanceof Timestamp ? iso(d[key]) : d[key]]))
        return { ...fields, id: doc.id, ...(source === "opportunities" ? {portalInquiryId:portalId(d)} : {}), ...(source === "payments" ? {opportunityId:doc.ref.parent.parent!.id}: {}) }
    })
    const last = result.docs.at(-1)
    return json({version:1,rows,next:result.size===size && last ? (grouped ? last.ref.path : last.id) : null})
}
async function readInquiries(params: URLSearchParams) {
    const sec = Number(params.get("seconds")), nano = Number(params.get("nanos") || 0), id = params.get("after") || ""
    if (!params.has("seconds") || !Number.isSafeInteger(sec) || sec < 0 || sec > 253402300799 || !Number.isInteger(nano) || nano < 0 || nano >= 1e9 || (id && !safeId(id))) return json({error:"Invalid cursor"},400)
    const cursor = new Timestamp(sec,nano)
    let query: FirebaseFirestore.Query = adminDb.collection("opportunities").orderBy("createdAt").orderBy(FieldPath.documentId())
    query = id ? query.startAfter(cursor,id) : query.startAt(cursor)
    const snap = await query.limit(40).get()
    const docs = snap.docs.filter(doc => {const d=doc.data();return own(d) && !d.deletedAt && clean(d.utmSource).toLowerCase() !== "basecrashpads-portal" && !portalId(d)})
    const ids = [...new Set(docs.map(doc=>clean(doc.get("contactId"))).filter(safeId))]
    const contacts = ids.length ? await adminDb.getAll(...ids.map(id=>adminDb.collection("contacts").doc(id)),{fieldMask:["name","email","phone","workspaceId"]}) : []
    const byId = new Map(contacts.filter(d=>d.exists && own(d.data()!)).map(d=>[d.id,d.data()!]))
    const rows = docs.map(doc=>{
        const d=doc.data(), contact=byId.get(d.contactId)
        return {id:doc.id,contactId:clean(d.contactId),name:clean(contact?.name) || clean(d.name).replace(/\s*- Inquiry$/i,""),email:clean(contact?.email || d.email),phone:clean(contact?.phone || d.phone),nonAStatus:d.nonAStatus || "unsure",base:clean(d.militaryBase || d.base),checkIn:iso(d.stayStartDate).slice(0,10),checkOut:iso(d.stayEndDate).slice(0,10),notes:clean(d.notes),reason:clean(d.reasonForStay),createdAt:iso(d.createdAt)}
    })
    const last = snap.docs.at(-1), at = last?.get("createdAt") as Timestamp | undefined
    return json({version:1,rows,cursor:last && at ? {seconds:at.seconds,nanos:at.nanoseconds,after:last.id} : null,more:snap.size===40})
}
export async function GET(req: Request) {
    if (!await authorized(req)) return json({error:"Unauthorized"},401)
    const p = new URL(req.url).searchParams, source = p.get("source") || ""
    try {
        if (source === "inquiries") return await readInquiries(p)
        if (Object.hasOwn(financialFields,source)) return await readFinance(source as Source,p.get("after") || "")
        return json({error:"Unknown report"},400)
    } catch {
        console.error("[basecrashpads-export] source read failed",Object.hasOwn(financialFields,source) ? source : "inquiries")
        return json({error:"Source temporarily unavailable"},503)
    }
}

export async function PATCH(req: Request) {
    if (!await authorized(req)) return json({error:"Unauthorized"}, 401)
    const update = await req.json().catch(() => null)
    if (!isValueUpdate(update)) return json({error:"Invalid opportunity valuation"}, 400)
    try {
        const ref = adminDb.collection("opportunities").doc(update.dealId)
        const result = await adminDb.runTransaction(async tx => {
            const deal = (await tx.get(ref)).data()
            if (!deal) return "unlinked"
            const status = valueDecision(deal, update)
            if (status === "unlinked" || status === "stale") return status
            const metadata = update.lodgingValuation
            if (status === "matched" && deal.baseCrashpadsValueVersion === update.version &&
                (!metadata || (deal.nonAStatus === update.nonAStatus && Object.entries(metadata).every(([key,val]) => deal.lodgingValuation?.[key] === val)))) return status
            const value = update.cents === null ? null : update.cents / 100
            if (status === "updated") {
                tx.set(ref.collection("lodgingValueHistory").doc(), {
                    previousValue: deal.opportunityValue ?? null, value, inquiryId: update.inquiryId,
                    sourceVersion: update.version, recordedAt: Timestamp.now(),
                })
            }
            tx.update(ref, { opportunityValue: value, portalInquiryId: update.inquiryId, baseCrashpadsValueVersion: update.version,
                ...(metadata ? {nonAStatus:update.nonAStatus, lodgingValuation:metadata} : {}) })
            return status
        })
        return result === "unlinked" ? json({error:"Linked opportunity not found"}, 409) : json({version:1,status:result})
    } catch {
        return json({error:"Opportunity update temporarily unavailable"}, 503)
    }
}
