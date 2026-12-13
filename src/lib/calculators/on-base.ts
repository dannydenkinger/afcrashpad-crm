import { governmentLodgingQuote, lodgingCatalog } from "../government-lodging";

export interface CalculationResult {
    totalCost: number;
    totalNights: number;
    breakdown: Array<{ date: string; rate: number }>;
}

export function calculateOnBaseLodging(base: string, startDateStr: string, endDateStr: string, catalog = lodgingCatalog): CalculationResult {
    const quote = governmentLodgingQuote(base, startDateStr, endDateStr, false, catalog);
    if (quote.cents === null) return {totalCost: 0, totalNights: 0, breakdown: []};
    const breakdown: CalculationResult["breakdown"] = [];
    for (const p of quote.periods) {
        for (let time = Date.parse(p.from); time < Date.parse(p.to); time += 86_400_000) {
            breakdown.push({date: new Date(time).toISOString().slice(0, 10), rate: p.nightly!});
        }
    }
    return {totalCost: quote.cents / 100, totalNights: quote.nights, breakdown};
}

export const baseToZip: Record<string, string> = {
    "Morris ANG, AZ": "85706",
    "Norfolk NAS, VA": "23511",
    "NAS Corpus Christi, TX": "78419",
    "Creech AFB, NV": "89018",
    "Air Force Academy, CO": "80840",
    "Altus AFB, OK": "73523",
    "Aviano AB, IT": "",
    "Barksdale AFB, LA": "71110",
    "Beale AFB, CA": "95903",
    "Buckley AFB, CO": "80011",
    "Cannon AFB, NM": "88103",
    "Columbus AFB, MS": "39710",
    "Davis-Monthan AFB, AZ": "85707",
    "Dobbins ARB, GA": "30069",
    "Dover AFB, DE": "19902",
    "Duke Field, FL": "32542",
    "Dyess AFB, TX": "79607",
    "Edwards AFB, CA": "93524",
    "Eglin AFB, FL": "32542",
    "Eielson AFB, AK": "99702",
    "Ellsworth AFB, SD": "57706",
    "Fairchild AFB, WA": "99011",
    "Goodfellow AFB, TX": "76908",
    "Grissom ARB, IN": "46971",
    "Gunter Annex, AL": "36114",
    "Hill AFB, UT": "84056",
    "Holloman AFB, NM": "88330",
    "Hurlburt Field, FL": "32544",
    "Incirlik AB, TR": "",
    "JB Andrews, MD": "20762",
    "JB Charleston, SC": "29404",
    "JB Elmendorf-Richardson, AK": "99506",
    "JB Langley-Eustis, VA": "23665",
    "JB MDL (Lakehurst Naval AWC), NJ": "08733",
    "JB MDL (McGuire-Dix), NJ": "08641",
    "JB San Antonio (Lackland), TX": "78236",
    "JB San Antonio (Randolph), TX": "78150",
    "Kadena AB, JP": "",
    "Keesler AFB, MS": "39534",
    "Kirtland AFB, NM": "87117",
    "Kunsan AB, KR": "",
    "Lajes Field, PT": "",
    "Laughlin AFB, TX": "78843",
    "Little Rock AFB, AR": "72099",
    "Luke AFB, AZ": "85309",
    "MacDill AFB, FL": "33621",
    "Malmstrom AFB, MT": "59402",
    "March ARB, CA": "92518",
    "Maxwell AFB, AL": "36112",
    "McConnell AFB, KS": "67221",
    "Minneapolis-Saint Paul ARS, MN": "55450",
    "Minot AFB, ND": "58705",
    "Misawa AB, JP": "",
    "Moody AFB, GA": "31699",
    "Morón AB, SP": "",
    "Mountain Home AFB, ID": "83648",
    "Nellis AFB, NV": "89191",
    "Niagara Falls ARS, NY": "14304",
    "Offutt AFB, NE": "68113",
    "Osan AB, KR": "",
    "Patrick AFB, FL": "32925",
    "Peterson AFB, CO": "80914",
    "Pensacola NAS, FL": "32508",
    "RAF Alconbury (Molesworth), UK": "",
    "RAF Croughton, UK": "",
    "RAF Lakenheath, UK": "",
    "RAF Mildenhall, UK": "",
    "Ramstein AB, DE": "",
    "Robins AFB, GA": "31098",
    "Scott AFB, IL": "62225",
    "Seymour Johnson AFB, NC": "27531",
    "Shaw AFB, SC": "29152",
    "Sheppard AFB, TX": "76311",
    "Spangdahlem AB, DE": "",
    "Travis AFB, CA": "94535",
    "Tyndall AFB, FL": "32403",
    "Vandenberg AFB, CA": "93437",
    "Westover ARB, MA": "01022",
    "Whiteman AFB, MO": "65305",
    "Wright-Patterson AFB, OH": "45433"
};
