// @vitest-environment node
import { describe, expect, it } from "vitest";
import { bracketTax, calculatePay, DEFAULT_INPUT, medicareLevy } from "../lib/tools/pay/calculate";
import { RATES } from "../lib/tools/pay/rates";
import { calculateSoleTrader, DEFAULT_SOLE_TRADER, type SoleTraderInput } from "../lib/tools/sole-trader/calculate";
import { dueDates, nextWeekday } from "../lib/tools/sole-trader/due-dates";
import { SOLE_TRADER_YEARS } from "../lib/tools/sole-trader/rates";

const run = (patch: Partial<SoleTraderInput> = {}) => calculateSoleTrader({ ...DEFAULT_SOLE_TRADER, ...patch });
/** A business with no GST, no costs and this much profit, in dollars. */
const profit = (dollars: number, patch: Partial<SoleTraderInput> = {}) =>
  run({ gstRegistered: false, salesCents: dollars * 100, costsCents: 0, ...patch });
const offset = (result: ReturnType<typeof run>, label: string) => result.tax.offsets.find((item) => item.label.startsWith(label))?.cents ?? 0;

describe("figures the ATO publishes", () => {
  it.each([
    ["2024-25", [0, 4_288, 31_288, 51_638]],
    ["2025-26", [0, 4_288, 31_288, 51_638]],
    ["2026-27", [0, 4_020, 31_020, 51_370]],
  ] as const)("starts each %s bracket from the ATO's base amount", (year, base) => {
    expect([18_200, 45_000, 135_000, 190_000].map((income) => profit(income, { year }).tax.bracketTax / 100)).toEqual(base);
  });

  it("steps up by the next rate one dollar past each bracket edge", () => {
    const step = (income: number) => profit(income + 1).tax.bracketTax - profit(income).tax.bracketTax;
    expect([18_199, 18_200, 44_999, 45_000, 135_000, 190_000].map(step)).toEqual([0, 15, 15, 30, 37, 45]);
  });

  it("agrees with the two PAYG instalment examples, whose undated amounts fit the 2020–21 brackets", () => {
    // Rob: $49,500 taxable, $7,544 of tax. Danielle: $90,000 from a $100,000 business, $20,437 after that year's $1,080 offset.
    const tax = (taxable: number) => bracketTax(taxable, RATES["2021-22"].resident)
      + medicareLevy({ year: "2021-22", taxable, senior: false, exemption: "none", partner: false, partnerIncome: 0, children: 0 }).levy;
    expect(Math.floor(tax(49_500) / 100)).toBe(7_544);
    expect(tax(90_000) / 100 - 1_080).toBe(20_437);
  });

  it("repays a study loan at the published amounts", () => {
    const loan = (income: number, year: SoleTraderInput["year"]) => profit(income, { year, studyLoan: true }).tax.loan / 100;
    expect([69_528, 69_529, 129_717].map((income) => loan(income, "2026-27"))).toEqual([0, 0.15, 9_028.35]);
    expect([67_000, 125_000, 179_286].map((income) => loan(income, "2025-26"))).toEqual([0, 8_700, 17_928.60]);
  });

  it("claims the ATO's home-office example, 1,440 hours at 70c", () => {
    expect(run({ year: "2025-26", homeHours: 1_440 }).homeClaim).toBe(100_800);
  });
  it("claims 88c a kilometre, then 91c from 2026–27, for 5,000 kilometres at most", () => {
    expect(run({ year: "2025-26", kilometres: 1_000 }).carClaim).toBe(88_000);
    expect([1_000, 5_000, 5_001, 20_000].map((kilometres) => run({ kilometres }).carClaim)).toEqual([91_000, 455_000, 455_000, 455_000]);
  });

  it("passes the loss tests the way the ATO's examples do", () => {
    // Joe: $155,000 taxable is under $250,000, so a loss counts once sales reach $20,000.
    const loss = (sales: number, patch: Partial<SoleTraderInput> = {}) =>
      profit(sales, { costsCents: (sales + 6_000) * 100, wageCents: 15_500_000, year: "2025-26", ...patch }).loss;
    expect(loss(20_000)).toMatchObject({ made: 600_000, used: 600_000, carried: 0 });
    expect(loss(19_999)).toMatchObject({ made: 600_000, used: 0, carried: 600_000 });
    expect(loss(5_000, { passesLossTest: true })).toMatchObject({ used: 600_000 });
    expect(loss(50_000, { wageCents: 24_999_900 }).used).toBe(600_000);
    expect(loss(50_000, { wageCents: 25_000_000 }).used).toBe(0);
  });
});

describe("GST", () => {
  it("reaches the registration threshold at $75,000, not a cent before", () => {
    expect(run({ gstRegistered: false, salesCents: 7_499_999 }).gst).toMatchObject({ mustRegister: false, toThreshold: 1 });
    expect(run({ gstRegistered: false, salesCents: 7_500_000 }).gst).toMatchObject({ mustRegister: true, toThreshold: 0 });
  });
  it("measures the threshold without GST", () => {
    expect(run({ salesCents: 8_249_900 }).gst.mustRegister).toBe(false);
    expect(run({ salesCents: 8_250_000 }).gst.mustRegister).toBe(true);
  });
  it("owes nothing and claims nothing when not registered", () => {
    const result = run({ gstRegistered: false, salesCents: 6_000_000, costsCents: 1_100_000 });
    expect(result.gst).toMatchObject({ onSales: 0, onCosts: 0, net: 0 });
    expect(result.profit).toBe(4_900_000);
  });
  it("gives one answer whether amounts are typed with GST or without", () => {
    const { input: _with, ...withGst } = run();
    const { input: _without, ...without } = run({ amountsIncludeGst: false, salesCents: 9_000_000, costsCents: 1_500_000 });
    expect(without).toEqual(withGst);
  });
  it("leaves out the parts with no GST in them", () => {
    const result = run({ salesCents: 10_000_000, salesWithoutGstCents: 4_500_000, costsCents: 2_100_000, costsWithoutGstCents: 1_000_000 });
    expect(result.gst).toMatchObject({ onSales: 500_000, onCosts: 100_000, net: 400_000 });
    expect(result).toMatchObject({ sales: 9_500_000, costs: 2_000_000, received: 10_000_000, costsPaid: 2_100_000 });
  });
});

describe("the set-aside", () => {
  it("adds up for the starting example", () => {
    // $75,000 profit: $13,020 of tax, less the $1,000 offset, plus $1,500 Medicare. Plus $7,500 of GST.
    const result = run();
    expect(result).toMatchObject({ profit: 7_500_000, setAside: 2_102_000, percent: 22, kept: 9_900_000 - 1_650_000 - 2_102_000 });
    expect(result.tax).toMatchObject({ bracketTax: 1_302_000, incomeTax: 1_202_000, medicare: 150_000, total: 1_352_000, bill: 1_352_000 });
  });
  it("matches the pay calculator when the same business income goes through it", () => {
    for (const year of SOLE_TRADER_YEARS)
      for (const income of [0, 12_000, 22_000, 30_000, 44_000, 68_000, 95_000, 140_000, 260_000])
        for (const wage of [0, 35_000, 90_000]) {
          const mine = profit(income, { year, wageCents: wage * 100, studyLoan: true, hospitalCover: false });
          const pay = calculatePay({ ...DEFAULT_INPUT, year, amountCents: wage * 100, businessIncomeCents: income * 100, studyLoan: true, hospitalCover: false });
          expect([mine.tax.taxable, mine.tax.incomeTax, mine.tax.medicare, mine.tax.surcharge, mine.tax.loan, mine.tax.total, mine.tax.bill], `${year} ${income} ${wage}`)
            .toEqual([pay.taxTime.taxable, pay.taxTime.incomeTax, pay.taxTime.medicare, pay.taxTime.surcharge, pay.taxTime.loan, pay.taxTime.total, 0 - pay.taxTime.refund]);
        }
  });
  it("never sets aside too little: the rounded-up share covers the whole amount", () => {
    for (let sales = 0; sales <= 400_000; sales += 1_730) {
      const result = run({ salesCents: sales * 100 });
      expect((result.received * result.percent) / 100).toBeGreaterThanOrEqual(result.setAside - 0.01);
      expect(result.percent).toBeLessThanOrEqual(100);
    }
  });
  it("taxes profit on top of a wage, and counts what the employer took", () => {
    const alone = profit(20_000), withWage = profit(20_000, { wageCents: 9_000_000 });
    expect(alone.percent).toBeLessThan(5);
    expect(withWage.percent).toBeGreaterThan(25);
    expect(profit(20_000, { wageCents: 9_000_000, wageWithheldCents: 2_500_000 }).tax.wageWithheld).toBe(2_500_000);
  });
  it("shows a refund as nothing to set aside", () => {
    const result = profit(5_000, { wageCents: 6_000_000, wageWithheldCents: 1_500_000 });
    expect(result.tax.bill).toBeLessThan(0);
    expect(result).toMatchObject({ setAside: 0, percent: 0, kept: 500_000 });
  });
  it("handles no sales at all", () => {
    expect(run({ salesCents: 0, costsCents: 0 })).toMatchObject({ setAside: 0, percent: 0, kept: 0, nextInstalment: 0 });
  });
});

describe("offsets and deductions", () => {
  it("gives 16% of the tax on business profit, up to $1,000", () => {
    // $30,000 of profit and nothing else: 16% of $1,770.
    expect(offset(profit(30_000), "Small business")).toBe(28_320);
    // Half of a $60,000 income is business, so 16% of half of $8,520.
    expect(offset(profit(30_000, { wageCents: 3_000_000, workExpensesCents: 0, year: "2025-26" }), "Small business")).toBe(Math.round(878_800 * 0.5 * 0.16));
    expect(offset(profit(200_000), "Small business")).toBe(100_000);
  });
  it("drops it for personal services income and at $5 million of turnover", () => {
    expect(offset(profit(80_000, { personalServices: true }), "Small business")).toBe(0);
    expect(offset(profit(4_999_999, { costsCents: 490_000_000 }), "Small business")).toBe(100_000);
    expect(offset(profit(5_000_000, { costsCents: 490_000_000 }), "Small business")).toBe(0);
  });
  it("gives the $1,000 standard deduction to a wage, never to business income", () => {
    expect(profit(80_000).tax.deductions).toBe(0);
    expect(profit(80_000, { wageCents: 40_000 }).tax.deductions).toBe(40_000);
    expect(profit(80_000, { wageCents: 3_000_000 }).tax.deductions).toBe(100_000);
  });
  it("counts claimed super as income for a study loan, so it doesn't lower the repayment", () => {
    const plain = profit(90_000, { studyLoan: true }), saver = profit(90_000, { studyLoan: true, superCents: 1_000_000 });
    expect(saver.tax.taxable).toBe(8_000_000);
    expect(saver.tax.loan).toBe(plain.tax.loan);
  });
  it("shares the super cap with an employer's super, and taxes what goes over", () => {
    const result = profit(50_000, { wageCents: 10_000_000, superCents: 3_000_000 });
    expect(result.tax.superOverCap).toBe(1_200_000 + 3_000_000 - 3_250_000);
    expect(offset(result, "Offset for super")).toBe(142_500);
  });
  it("uses earlier losses against this year's profit only", () => {
    expect(profit(10_000, { pastLossesCents: 1_500_000, wageCents: 5_000_000 }).loss).toMatchObject({ pastUsed: 1_000_000, carried: 500_000 });
  });
});

describe("when it falls due", () => {
  it("uses the ATO's activity statement dates, moved off weekends", () => {
    const dues = dueDates(run(), "quarter", 0);
    // 28 February 2027 is a Sunday.
    expect(dues.map((due) => due.date)).toEqual(["2026-10-28", "2027-03-01", "2027-04-28", "2027-07-28", "2027-11-21"]);
    expect(["2026-11-21", "2026-11-22", "2026-11-23"].map(nextWeekday)).toEqual(["2026-11-23", "2026-11-23", "2026-11-23"]);
  });
  it("adds up to the year whatever the cycle", () => {
    const result = run({ salesCents: 9_900_007 });
    for (const cycle of ["quarter", "year"] as const) {
      const dues = dueDates(result, cycle, 250_000);
      expect(dues.reduce((sum, due) => sum + due.total, 0)).toBe(result.setAside);
    }
    const [monthly, ...rest] = dueDates(result, "month", 250_000);
    expect(Math.abs(monthly!.total * 12 + rest.reduce((sum, due) => sum + due.total, 0) - result.setAside)).toBeLessThanOrEqual(6);
    // Monthly reporters pay instalments on the 21st.
    expect(rest.map((due) => due.date)).toEqual(["2026-10-21", "2027-01-21", "2027-04-21", "2027-07-21", "2027-11-21"]);
  });
  it("has one bill when there's no GST and no instalments", () => {
    expect(dueDates(profit(50_000), "quarter", 0).map((due) => due.id)).toEqual(["return"]);
  });
  it("expects instalments next year only past the ATO's entry points", () => {
    // Tax payable has to reach $1,000.
    expect(profit(28_000).nextInstalment).toBe(0);
    expect(profit(80_000).nextInstalment).toBe(Math.round(profit(80_000).tax.bill / 4));
    // Under $4,000 of business and investment income, a wage earner's bill doesn't bring them on.
    expect(profit(3_999, { wageCents: 15_000_000, wageWithheldCents: 0 }).nextInstalment).toBe(0);
    expect(profit(4_000, { wageCents: 15_000_000, wageWithheldCents: 0 }).nextInstalment).toBeGreaterThan(0);
  });
});
