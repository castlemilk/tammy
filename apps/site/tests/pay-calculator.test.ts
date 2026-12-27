// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  bracketTax, calculatePay, DEFAULT_INPUT, lowIncomeOffset, medicareLevy, middleIncomeOffset, seniorsOffset, seniorsOffsetFrom,
  studyLoanRepayment, surchargeRate, type PayInput,
} from "../lib/tools/pay/calculate";
import { careShare, familyTaxBenefit } from "../lib/tools/pay/family";
import { PAY_YEARS, RATES } from "../lib/tools/pay/rates";
import { withholdFromBonus, withholdFromPay, type PayCycle } from "../lib/tools/pay/withholding";

const pay = (patch: Partial<PayInput> = {}) => calculatePay({ ...DEFAULT_INPUT, ...patch });
const cents = (dollars: number) => Math.round(dollars * 100);

/**
 * The ATO's own sample data for Schedule 1 from 1 July 2026, published 17 June 2026:
 * earnings, then no threshold, threshold, foreign, full and half Medicare exemption.
 */
const ATO_WEEKLY = `116:17,0,35,0,0;187:28,0,56,0,0;188:28,0,56,0,0;250:41,0,75,0,0;361:64,0,108,0,0;362:65,0,109,0,0;370:66,1,111,1,1;371:66,1,111,1,1;514:92,23,154,23,23;515:92,23,154,23,23;537:99,26,161,26,26;538:100,27,161,27,27;672:143,60,202,47,47;673:143,60,202,47,47;720:158,68,216,54,54;721:159,68,216,54,54;864:205,94,259,77,77;865:205,94,259,77,77;907:219,108,272,90,90;908:219,108,272,90,90;931:227,116,279,97,98;932:227,116,280,97,98;1134:292,181,340,158,170;1135:292,181,340,159,170;1281:339,229,384,203,216;1282:339,229,385,203,216;1844:519,409,553,372,390;1845:519,409,553,372,391;2119:607,497,636,454,475;2120:607,497,636,455,476;2245:647,537,673,492,515;2246:647,537,674,492,515;2490:743,615,747,566,590;2491:743,616,747,566,591;2595:784,649,778,597,623;2596:784,649,779,597,623;2652:806,671,800,618,645;2653:806,672,800,619,645;2736:839,704,831,649,677;2898:902,767,891,709,738;2899:902,768,891,710,739;3302:1059,925,1040,859,892;3303:1060,925,1041,859,892;3652:1224,1061,1170,988,1025;3653:1224,1062,1170,989,1025`;
const ATO_OTHER: Record<"fortnight" | "month", string> = {
  fortnight: "2562:678,458,768,406,432",
  month: "1603.33:286,4,481,4,4;2331.33:433,117,698,117,117;3930.33:949,468,1179,390,390;5551:1469,992,1664,880,936;9182.33:2630,2154,2756,1967,2058;10794.33:3220,2669,3237,2453,2561;15829.67:5304,4602,5070,4286,4442",
};
const rows = (text: string) => text.split(";").map((row) => {
  const [earnings, amounts] = row.split(":") as [string, string];
  return [Number(earnings), amounts.split(",").map(Number)] as const;
});
const scales = (earnings: number, cycle: PayCycle) => [
  withholdFromPay("2026-27", cents(earnings), cycle, "second-job"),
  withholdFromPay("2026-27", cents(earnings), cycle, "resident"),
  withholdFromPay("2026-27", cents(earnings), cycle, "foreign"),
  withholdFromPay("2026-27", cents(earnings), cycle, "resident", { exemption: "full" }),
  withholdFromPay("2026-27", cents(earnings), cycle, "resident", { exemption: "half" }),
].map((result) => result?.tax);

describe("withholding matches the ATO's published sample data", () => {
  it.each(rows(ATO_WEEKLY))("$%d a week", (earnings, expected) => expect(scales(earnings, "week")).toEqual(expected));
  it.each(rows(ATO_WEEKLY))("$%d a week, paid fortnightly at twice as much", (earnings, expected) =>
    expect(scales(earnings * 2, "fortnight")).toEqual(expected.map((amount) => amount * 2)));
  it.each(rows(ATO_OTHER.fortnight))("$%d a fortnight", (earnings, expected) => expect(scales(earnings, "fortnight")).toEqual(expected));
  it.each(rows(ATO_OTHER.month))("$%d a month", (earnings, expected) => expect(scales(earnings, "month")).toEqual(expected));

  it("takes the study loan part from Schedule 8's worked examples", () => {
    expect(withholdFromPay("2026-27", cents(2608.36), "week", "resident", { loan: true })?.loan).toBe(193);
    expect(withholdFromPay("2026-27", cents(4409.75), "fortnight", "resident", { loan: true })?.loan).toBe(260);
    expect(withholdFromPay("2026-27", cents(10627.88), "month", "second-job", { loan: true })?.loan).toBe(979);
  });

  it("starts each 2023–24 study loan band where the ATO's weekly table does", () => {
    const loan = RATES["2023-24"].loanWithholding;
    expect(loan?.claimed.map(([from]) => from)).toEqual([991, 1144, 1213, 1286, 1363, 1445, 1531, 1623, 1721, 1824, 1933, 2049, 2172, 2303, 2441, 2587, 2743, 2907]);
    expect(loan?.notClaimed.map(([from]) => from)).toEqual([641, 794, 863, 936, 1013, 1095, 1181, 1273, 1371, 1474, 1583, 1699, 1822, 1953, 2091, 2237, 2393, 2557]);
  });

  it("spreads a bonus over the year's pays and never takes more than 47% of it", () => {
    const perWeek = withholdFromPay("2026-27", 160_000, "week", "resident")!.tax - withholdFromPay("2026-27", 150_000, "week", "resident")!.tax;
    expect(withholdFromBonus("2026-27", 150_000, 520_000, "week", "resident")?.tax).toBe(perWeek * 52);
    expect(withholdFromBonus("2026-27", 1_000_000, 1_000_000, "week", "resident")?.tax).toBeLessThanOrEqual(4_700);
  });

  it("takes the top rate without a tax file number, and has no table for 2027–28", () => {
    expect(withholdFromPay("2026-27", 100_099, "week", "no-tfn")).toEqual({ tax: 470, loan: 0 });
    expect(withholdFromPay("2027-28", 100_000, "week", "resident")).toBeNull();
  });
});

describe("the year's tax", () => {
  it("matches the base amounts in the ATO's rate tables at every bracket", () => {
    const at = (year: (typeof PAY_YEARS)[number], kind: "resident" | "foreign" | "workingHoliday", incomes: number[]) =>
      incomes.map((income) => bracketTax(income, RATES[year][kind]) / 100);
    expect(at("2021-22", "resident", [18_200, 45_000, 120_000, 180_000])).toEqual([0, 5_092, 29_467, 51_667]);
    expect(at("2025-26", "resident", [18_200, 45_000, 135_000, 190_000])).toEqual([0, 4_288, 31_288, 51_638]);
    expect(at("2026-27", "resident", [18_200, 18_201, 45_000, 135_000, 190_000])).toEqual([0, 0.15, 4_020, 31_020, 51_370]);
    expect(at("2023-24", "foreign", [120_000, 180_000])).toEqual([39_000, 61_200]);
    expect(at("2026-27", "foreign", [135_000, 190_000])).toEqual([40_500, 60_850]);
    expect(at("2023-24", "workingHoliday", [45_000, 120_000, 180_000])).toEqual([6_750, 31_125, 53_325]);
    expect(at("2026-27", "workingHoliday", [45_000, 135_000, 190_000])).toEqual([6_750, 33_750, 54_100]);
  });

  it("steps the offsets down where the ATO says", () => {
    expect([37_500, 45_000, 66_667].map((income) => lowIncomeOffset(income) / 100)).toEqual([700, 325, 0]);
    expect([37_000, 48_000, 90_000, 126_000].map((income) => middleIncomeOffset(income) / 100)).toEqual([675, 1_500, 1_500, 420]);
    expect([seniorsOffsetFrom("2025-26", false), seniorsOffsetFrom("2025-26", true)]).toEqual([34_919, 30_994]);
    expect([seniorsOffsetFrom("2022-23", false), seniorsOffsetFrom("2022-23", true)]).toEqual([32_279, 28_974]);
    expect([seniorsOffset("2025-26", 34_919, false), seniorsOffset("2025-26", 52_759, false), seniorsOffset("2025-26", 43_810, true)]).toEqual([223_000, 0, 0]);
  });

  it("works the Medicare levy out as the ATO's family example does", () => {
    // ATO: aged 68, taxable income $49,700, partner on $21,700, seniors offset: $92.90.
    const ato = { year: "2025-26", taxable: 49_700, senior: true, exemption: "none", partner: true, partnerIncome: 21_700, children: 0 } as const;
    expect(medicareLevy(ato)).toEqual({ levy: 9_290, reducedForFamily: true });
    const single = (taxable: number) => medicareLevy({ year: "2025-26", taxable, senior: false, exemption: "none", partner: false, partnerIncome: 0, children: 0 }).levy;
    expect(single(28_011)).toBe(0);
    expect(single(28_021)).toBe(100);
    expect(single(35_013)).toBe(70_020);
    expect(single(100_000)).toBe(200_000);
  });

  it("puts each surcharge tier and study loan band on the right side of its edge", () => {
    expect([105_000, 105_001, 123_000, 123_001, 164_000, 164_001].map((income) => surchargeRate("2026-27", income, false, 0)))
      .toEqual([0, 0.01, 0.01, 0.0125, 0.0125, 0.015]);
    expect([211_500, 213_000, 213_001].map((income) => surchargeRate("2026-27", income, true, 3))).toEqual([0, 0, 0.01]);
    expect([69_528, 69_529, 129_717, 186_050, 186_051].map((income) => studyLoanRepayment("2026-27", income) / 100))
      .toEqual([0, 0.15, 9_028.35, 18_604.96, 18_605.10]);
    expect([54_434, 54_435, 62_851].map((income) => studyLoanRepayment("2024-25", income) / 100)).toEqual([0, 544.35, 1_257.02]);
  });
});

describe("a whole pay", () => {
  it("works out $60,000 in 2026–27 with the standard deduction", () => {
    const result = pay({ amountCents: cents(60_000), cycle: "month" });
    expect(result.payslips.week.tax).toBe(18_700);
    expect(result.payslips.fortnight.tax).toBe(37_400);
    expect(result.payslips.month.tax).toBe(81_000);
    expect(result.taxTime).toMatchObject({ taxable: cents(59_000), bracketTax: cents(8_220), offsetsUsed: cents(115), medicare: cents(1_180), total: cents(9_285), withheld: cents(9_720), refund: cents(435), standardDeduction: true });
    expect(result.super).toMatchObject({ employer: cents(7_200), contributionsTax: cents(1_080) });
    expect(result.package).toBe(cents(67_200));
  });

  it("agrees with the low-income case", () => {
    const { taxTime } = pay({ amountCents: cents(30_000) });
    expect(taxTime).toMatchObject({ taxable: cents(29_000), medicare: 9_890, total: 101_890 });
  });

  it("adds up: the money kept, tax and packaging is everything earned", () => {
    for (const year of PAY_YEARS) for (const status of ["resident", "second-job", "foreign", "working-holiday", "no-tfn"] as const) {
      const result = pay({ year, status, studyLoan: true, amountCents: cents(123_456.78), bonusCents: cents(10_000), superSacrificeCents: cents(5_000), superAfterTaxCents: cents(1_000), mainJobCents: status === "second-job" ? cents(40_000) : 0 });
      const { taxTime } = result;
      expect(taxTime.takeHome + taxTime.total + result.super.sacrificed + result.super.afterTax).toBe(result.grossPay + result.input.mainJobCents);
      for (const slip of Object.values(result.payslips)) {
        expect(slip.gross - slip.beforeTax - slip.tax - slip.loan - slip.afterTax).toBe(slip.net);
        for (const amount of [slip.gross, slip.tax, slip.net, slip.super]) expect(Number.isSafeInteger(amount)).toBe(true);
        expect(slip.bonus!.gross - slip.bonus!.tax - slip.bonus!.loan).toBe(slip.bonus!.net);
      }
    }
  });

  it("takes super out of a package, up to the employer's limit", () => {
    expect(pay({ amountCents: cents(112_000), includesSuper: true })).toMatchObject({ basePay: cents(100_000), package: cents(112_000) });
    const high = pay({ amountCents: cents(400_000), includesSuper: true });
    expect(high.super.employer).toBe(cents(270_830 * 0.12));
    expect(high.package).toBe(cents(400_000));
    expect(pay({ amountCents: cents(400_000), superStopsAtMaximum: false }).super.employer).toBe(cents(48_000));
  });

  it("reads hourly, daily and part-time pay, with weeks off", () => {
    expect(pay({ per: "hour", amountCents: 4_000, hoursPerWeek: 20 }).basePay).toBe(cents(41_600));
    const casual = pay({ per: "hour", amountCents: 4_000, hoursPerWeek: 20, unpaidWeeks: 6 });
    expect(casual.basePay).toBe(cents(36_800));
    expect(casual.payslips.week).toMatchObject({ pays: 46, gross: cents(800) });
    expect(pay({ per: "day", amountCents: cents(500), daysPerWeek: 3 }).basePay).toBe(cents(78_000));
    expect(pay({ amountCents: cents(76_000), partTime: true, hoursPerWeek: 19 }).basePay).toBe(cents(38_000));
    expect(pay({ amountCents: cents(104_000), purchasedLeaveWeeks: 4 }).basePay).toBe(cents(96_000));
  });

  it("adds overtime by loading or rate, without super unless asked", () => {
    const line = { hours: 4, per: "week", multiple: 1.5, rateCents: 0, weeks: 10, paysSuper: false } as const;
    const result = pay({ per: "hour", amountCents: 4_000, overtime: [line] });
    expect(result.overtimePay).toBe(cents(2_400));
    expect(result.super.employer).toBe(Math.round(result.basePay * 0.12));
    expect(pay({ overtime: [{ ...line, multiple: null, rateCents: 6_000 }] }).overtimePay).toBe(cents(2_400));
  });

  it("counts a second job on top of the first", () => {
    const { taxTime } = pay({ status: "second-job", amountCents: cents(20_000), mainJobCents: cents(80_000) });
    expect(taxTime.taxable).toBe(cents(99_000));
    // Each employer sees only its own pay, so two jobs can leave a bill: $622 and $138 a fortnight against $22,200.
    expect(taxTime).toMatchObject({ withheld: cents(622 * 26 + 138 * 26), total: cents(22_200) });
  });

  it("charges Division 293 on the smaller of the excess and the contributions", () => {
    expect(pay({ amountCents: cents(400_000) }).super.division293).toBe(cents(270_830 * 0.12 * 0.15));
    expect(pay({ amountCents: cents(200_000) }).super.division293).toBe(0);
  });

  it("taxes super over the cap, with 15% credited", () => {
    const result = pay({ amountCents: cents(200_000), superSacrificeCents: cents(20_000) });
    expect(result.super).toMatchObject({ overCap: cents(11_500), capLeft: 0 });
    expect(result.taxTime.offsets).toContainEqual({ label: "Offset for super over the cap", cents: cents(1_725) });
    expect(pay({ amountCents: cents(200_000), superSacrificeCents: cents(20_000), unusedCapCents: cents(11_500) }).super.overCap).toBe(0);
  });

  it("pays the co-contribution and the low income super offset", () => {
    expect(pay({ amountCents: cents(40_000), superAfterTaxCents: cents(1_000) }).super.coContribution).toBe(cents(500));
    expect(pay({ amountCents: cents(64_293), superAfterTaxCents: cents(1_000) }).super.coContribution).toBe(0);
    expect(pay({ amountCents: cents(30_000) }).super.lowIncomeOffset).toBe(cents(500));
    expect(pay({ amountCents: cents(20_000) }).super.lowIncomeOffset).toBe(cents(360));
    expect(pay({ year: "2027-28", amountCents: cents(45_000) }).super.lowIncomeOffset).toBe(cents(810));
  });

  it("packages a petrol car with an after-tax contribution, and an electric one without", () => {
    const car = { amountCents: cents(100_000), carCostCents: cents(18_000), carValueCents: cents(50_000) };
    expect(pay(car).packaging).toMatchObject({ carBeforeTax: cents(8_000), carAfterTax: cents(10_000), reportable: 0 });
    const electric = pay({ ...car, carElectric: true });
    expect(electric.packaging).toMatchObject({ carExempt: true, carBeforeTax: cents(18_000), carAfterTax: 0, reportable: cents(18_868) });
    expect(electric.taxTime.takeHome).toBeGreaterThan(pay(car).taxTime.takeHome);
    expect(pay({ ...car, carElectric: true, carValueCents: cents(95_000) }).packaging.carExempt).toBe(false);
  });

  it("limits a hospital worker's packaging and counts it for the study loan", () => {
    const result = pay({ employer: "hospital", packagedCents: cents(9_010), studyLoan: true, amountCents: cents(80_000) });
    expect(result.packaging).toMatchObject({ limit: 901_000, overLimit: 0, reportable: cents(17_000.07) });
    expect(result.taxTime.loan).toBe(studyLoanRepayment("2026-27", 70_990 - 1_000 + 17_000));
    expect(pay({ employer: "none", packagedCents: cents(9_010) }).packaging.reportable).toBe(0);
  });

  it("uses real work expenses only when they beat the standard deduction", () => {
    expect(pay({ workExpensesCents: cents(600) }).taxTime).toMatchObject({ deductions: cents(1_000), standardDeduction: true });
    expect(pay({ workExpensesCents: cents(1_600) }).taxTime).toMatchObject({ deductions: cents(1_600), standardDeduction: false });
    expect(pay({ year: "2025-26" }).taxTime.deductions).toBe(0);
    expect(pay({ status: "foreign" }).taxTime.deductions).toBe(0);
  });

  it("refunds franking credits and leaves a business loss out", () => {
    const { taxTime } = pay({ amountCents: 0, investmentIncomeCents: cents(7_000), frankingCents: cents(3_000) });
    expect(taxTime.refund).toBe(cents(3_000));
    expect(pay({ businessIncomeCents: cents(1_000), businessCostsCents: cents(5_000) }).taxTime.otherIncome).toBe(0);
  });

  it("spreads the year's tax over 2027–28 pays", () => {
    const result = pay({ year: "2027-28", amountCents: cents(78_000) });
    expect(result.averaged).toBe(true);
    expect(result.payslips.fortnight.tax).toBe(Math.round((cents(3_752 + 9_900 + 1_560)) / 26));
    expect(result.taxTime.offsets).toContainEqual({ label: "Working Australians tax offset", cents: cents(250) });
  });

  it("never gives a negative pay when more is packaged than earned", () => {
    const result = pay({ amountCents: cents(10_000), superSacrificeCents: cents(30_000), otherSacrificeCents: cents(5_000) });
    expect(result.super.sacrificed).toBe(cents(10_000));
    expect(result.payslips.week.taxable).toBe(0);
    expect(pay({ per: "hour", hoursPerWeek: 0 }).payslips.week.net).toBe(0);
    expect(pay({ per: "hour", unpaidWeeks: 52 }).payslips.week.net).toBe(0);
  });
});

describe("family tax benefit, 2026–27", () => {
  const one = { under5: 0, from5: 1, from13: 0, couple: false, income: 60_000, partnerIncome: 0, care: 100, childSupportReceived: 0 };
  it("pays one parent the full rate below the income test", () => {
    expect(familyTaxBenefit(one).total).toBe(cents(6_139.30 + 970.90 + 3_646.35 + 478.15));
  });
  it("shares by care the way the guide's table does", () => {
    expect([34, 35, 40, 47, 48, 52, 53, 60, 65, 66].map((care) => Math.round(careShare(care) * 100))).toEqual([0, 25, 35, 49, 50, 50, 51, 65, 75, 100]);
  });
  it("follows the income tests", () => {
    expect(familyTaxBenefit({ ...one, income: 79_131 }).partA).toBe(cents(6_139.30 + 970.90 - 2_000));
    expect(familyTaxBenefit({ ...one, income: 100_000 }).partA).toBe(cents(1_971));
    expect(familyTaxBenefit({ ...one, income: 124_328 }).partB).toBe(0);
    expect(familyTaxBenefit({ ...one, income: 200_000 }).total).toBe(0);
    const couple = { ...one, couple: true, partnerIncome: 17_154 };
    expect(familyTaxBenefit(couple).partB).toBe(cents(3_646.35 + 478.15 - 2_000));
    expect(familyTaxBenefit({ ...couple, from5: 0, from13: 1 }).partB).toBe(0);
  });
  it("counts child support over the free area at half", () => {
    expect(familyTaxBenefit({ ...one, childSupportReceived: 4_080.50 }).partA).toBe(cents(6_139.30 + 970.90 - 1_000));
    expect(familyTaxBenefit({ ...one, childSupportReceived: 90_000 }).partA).toBe(cents(1_971 + 970.90));
  });
});
