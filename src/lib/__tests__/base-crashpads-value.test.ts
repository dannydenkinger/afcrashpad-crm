import { describe, expect, it } from "vitest"
import { isValueUpdate, linkedInquiry, valueDecision } from "../base-crashpads-value"

const u={dealId:"crm_123",inquiryId:"request-abc",cents:30350,version:"001800000000:123456789"}
const old={utmSource:"basecrashpads-portal",notes:"Website Inquiry:\nNotes: Portal inquiry request-abc · non-A: yes",opportunityValue:199}
describe("linked lodging valuation",()=>{
    it("requires an exact portal link on an active record in the AFCrashpad workspace",()=>{
        expect(linkedInquiry(old)).toBe(u.inquiryId)
        for (const d of [{...old,utmSource:"other"},{...old,deletedAt:"yesterday"},{...old,workspaceId:"other"},{...old,portalInquiryId:"wrong"}]) {
            expect(valueDecision(d,u)).toBe("unlinked")
        }
    })
    it("rejects malformed amounts, resource paths and versions",()=>{
        expect(isValueUpdate(u)).toBe(true)
        expect(isValueUpdate({...u,cents:null})).toBe(true)
        for (const patch of [{cents:0.01},{cents:-1},{cents:Infinity},{cents:"123"},{dealId:"a/b"},{inquiryId:".."},{version:"2026"}]) expect(isValueUpdate({...u,...patch})).toBe(false)
    })
    it("handles retries, missing values and older writes without overwriting a newer allowance",()=>{
        expect(valueDecision(old,u)).toBe("updated")
        expect(valueDecision({...old,opportunityValue:303.50,baseCrashpadsValueVersion:u.version},u)).toBe("matched")
        expect(valueDecision({...old,opportunityValue:null},{...u,cents:null})).toBe("matched")
        expect(valueDecision({...old,baseCrashpadsValueVersion:"001800000000:123456790"},u)).toBe("stale")
    })
})
