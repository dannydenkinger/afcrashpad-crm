import { describe, expect, it } from "vitest";
import { governmentLodgingQuote } from "../government-lodging";
import { formNonAStatus } from "../official-lodging-server";

describe("inquiry lodging allowance", () => {
  it.each([
    [{}, "unsure", 20100],
    [{non_a:"no"}, "no", 20100],
    [{nonAStatus:"unsure",non_a:"yes"}, "unsure", 20100],
    [{notes:"What if I get a non-A later?"}, "unsure", 20100],
  ])("uses standard quarters unless a letter is reported", (data, expected, cents) => {
    const response=formNonAStatus(data as Record<string, unknown>);
    expect(response).toBe(expected);
    expect(governmentLodgingQuote("Keesler AFB, MS","2026-09-30","2026-10-02",response==="yes").cents).toBe(cents);
  });
  it("uses lodging for each locality month after an affirmative answer", () => {
    expect(formNonAStatus({nonAvailability:true})).toBe("yes");
    expect(formNonAStatus({special_accommodations:["Non-A letter"]})).toBe("yes");
    const quote=governmentLodgingQuote("air-force-academy","2027-05-31","2027-06-02",true);
    expect(quote.cents).toBe(30400);
    expect(quote.periods.map(p=>p.nightly)).toEqual([128,176]);
  });
  it("uses the 162nd Wing’s designated quarters at Davis-Monthan", () => {
    const dates=["2024-09-30","2024-10-02"] as const;
    expect(governmentLodgingQuote("Morris ANG",...dates,false)).toEqual(governmentLodgingQuote("Davis-Monthan AFB, AZ",...dates,false));
  });
  it("leaves incomplete coverage pending", () => {
    expect(governmentLodgingQuote("keesler-afb","2027-09-30","2027-10-02",false)).toMatchObject({cents:null,missingNights:1});
    expect(governmentLodgingQuote("unknown","2027-01-01","2027-01-03",false)).toMatchObject({cents:null,status:"missing-base"});
  });
});
