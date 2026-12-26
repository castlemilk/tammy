// @vitest-environment node
import { calculateInvoice, validateInvoiceDraft } from "@tammy/invoices/model";
import { describe, expect, it } from "vitest";
import { checkAbn, formattedAbn } from "../lib/tools/abn";
import { calculateBreakEven, formatAudBigInt } from "../lib/tools/break-even";
import { addCalendarDays, aud, gstBreakdown, parseAudCents, parseQuantityMilli } from "../lib/tools/calculations";
import { estimateCashRunway, formatRunway } from "../lib/tools/cash-runway";
import { plainDocumentError } from "../lib/tools/document-errors";
import { calculateMargin, formatPercent } from "../lib/tools/margins";
import { prepareSimpleBas, quarterlyBasReference } from "../lib/tools/simpler-bas";

describe("money, quantities and dates", () => {
  it.each([
    ["1,234.50", 123450], ["0.05", 5], ["1.235", null], ["-1", null], ["1e4", null], ["", null],
  ])("reads the AUD amount %j as %j cents", (input, cents) => expect(parseAudCents(input)).toBe(cents));

  it.each([
    ["1.125", 1125], ["0.001", 1], ["0", null], ["1000.001", null],
  ])("reads the quantity %j as %j thousandths", (input, milli) => expect(parseQuantityMilli(input)).toBe(milli));

  it("formats exact cents, including revenues beyond floating-point range", () => {
    expect(aud(123450)).toBe("$1,234.50");
    expect(formatAudBigInt(900000n)).toBe("$9,000.00");
    expect(formatAudBigInt(-123456n)).toBe("-$1,234.56");
    expect(formatAudBigInt(900719925474099300n)).toBe("$9,007,199,254,740,993.00");
  });

  it.each([
    ["2028-02-28", 1, "2028-02-29"], ["2028-01-31", 30, "2028-03-01"], ["2026-11-01", 14, "2026-11-15"],
    ["2026-02-29", 14, null], ["not-a-date", 14, null],
  ])("adds calendar days to %s independent of DST", (start, days, due) => expect(addCalendarDays(start, days)).toBe(due));
});

describe("GST and BAS", () => {
  it("adds and extracts standard GST with cent rounding", () => {
    const hundred = { exclusiveCents: 10000, gstCents: 1000, inclusiveCents: 11000 };
    expect(gstBreakdown(10000, "add")).toEqual(hundred);
    expect(gstBreakdown(11000, "remove")).toEqual(hundred);
    expect(gstBreakdown(5, "add").gstCents).toBe(1);
    expect(gstBreakdown(4, "add").gstCents).toBe(0);
    expect(gstBreakdown(11, "remove").gstCents).toBe(1);
    expect(() => gstBreakdown(-1, "add")).toThrow();
  });

  it("derives the Simpler BAS labels in exact cents", () => {
    expect(prepareSimpleBas({
      taxableSalesInclusiveCents: 2200000, otherReportableSalesCents: 0, creditablePurchasesInclusiveCents: 715000,
    })).toEqual({
      totalSalesCents: 2200000, gstOnSalesCents: 200000, eligibleGstCreditsCents: 65000, netGstCents: 135000,
      entryG1Whole: 22000, entry1AWhole: 2000, entry1BWhole: 650, entryNetWhole: 1350,
    });
  });

  it("adds other G1 sales and truncates each label to whole dollars separately", () => {
    expect(prepareSimpleBas({
      taxableSalesInclusiveCents: 1101, otherReportableSalesCents: 10099, creditablePurchasesInclusiveCents: 0,
    })).toMatchObject({ totalSalesCents: 11200, gstOnSalesCents: 100, entryG1Whole: 112, entry1AWhole: 1, entry1BWhole: 0 });
    expect(() => prepareSimpleBas({
      taxableSalesInclusiveCents: -1, otherReportableSalesCents: 0, creditablePurchasesInclusiveCents: 0,
    })).toThrow();
  });

  it("lists standard BAS dates without claiming to apply extensions", () => {
    const quarters = ([1, 2, 3, 4] as const).map((quarter) => quarterlyBasReference(2026, quarter));
    expect(quarters.map((quarter) => quarter.standardDueDate)).toEqual(["2026-10-28", "2027-02-28", "2027-04-28", "2027-07-28"]);
    for (const quarter of quarters) expect(quarter.note).toContain("ATO statement");
    expect(() => quarterlyBasReference(2026, 0 as 1)).toThrow();
  });
});

describe("ABN, pricing and cash", () => {
  it("validates the ABN checksum without implying registration", () => {
    expect(checkAbn("")).toMatchObject({ status: "empty" });
    expect(checkAbn("51 824 753 556")).toMatchObject({ status: "valid", digits: "51824753556" });
    for (const wrong of ["51824753557", "ABN 51824753556", "123"]) expect(checkAbn(wrong).status, wrong).toBe("invalid");
    expect(formattedAbn("51824753556")).toBe("51 824 753 556");
    expect(checkAbn("51824753556").explanation).toContain("does not establish registration");
  });

  it("distinguishes margin, markup, profit and zero-denominator cases", () => {
    expect(calculateMargin(8000, 12000)).toEqual({ profitCents: 4000, marginPercent: 33.33, markupPercent: 50 });
    expect(calculateMargin(12000, 8000)).toEqual({ profitCents: -4000, marginPercent: -50, markupPercent: -33.33 });
    expect(calculateMargin(0, 10000)).toMatchObject({ profitCents: 10000, marginPercent: 100, markupPercent: null });
    expect(calculateMargin(10000, 0)).toMatchObject({ profitCents: -10000, marginPercent: null, markupPercent: -100 });
    expect(formatPercent(null)).toBe("Not defined");
    expect(formatPercent(33.33)).toBe("33.33%");
    expect(() => calculateMargin(-1, 100)).toThrow();
  });

  it("calculates whole-unit break-even, and says when a price can never reach it", () => {
    expect(calculateBreakEven(300000, 12000, 8000)).toEqual({ status: "possible", contributionCents: 4000, units: 75n, revenueCents: 900000n });
    expect(calculateBreakEven(300001, 12000, 8000)).toMatchObject({ units: 76n });
    expect(calculateBreakEven(300000, 8000, 8000)).toMatchObject({ status: "unreachable", units: null });
    expect(calculateBreakEven(300000, 7000, 8000)).toMatchObject({ status: "unreachable", contributionCents: -1000 });
    expect(calculateBreakEven(0, 8000, 8000)).toMatchObject({ status: "possible", units: 0n });
    expect(() => calculateBreakEven(-1, 12000, 8000)).toThrow();
  });

  it("distinguishes net burn, positive cash flow and no available cash", () => {
    expect(estimateCashRunway(2400000, 600000, 1000000)).toEqual({ status: "decreasing", monthlyNetCents: -400000, runwayTenths: 60 });
    expect(formatRunway(60)).toBe("6.0 months");
    expect(estimateCashRunway(0, 600000, 1000000)).toMatchObject({ status: "decreasing", runwayTenths: 0 });
    expect(estimateCashRunway(2000000, 1000000, 900000)).toMatchObject({ status: "nondecreasing", runwayTenths: null });
    expect(estimateCashRunway(2000000, 1000000, 1000000)).toMatchObject({ status: "nondecreasing", monthlyNetCents: 0 });
    expect(() => estimateCashRunway(NaN, 100, 200)).toThrow();
    expect(() => estimateCashRunway(-1, 100, 200)).toThrow();
  });
});

describe("invoice arithmetic shared with the desktop app", () => {
  it("rounds GST by line and leaves GST-free lines untaxed", () => {
    const draft = validateInvoiceDraft({
      number: "INV-001", issueDate: "2026-11-04", dueDate: "2026-11-18",
      customerName: "Test customer", customerAddress: "Melbourne VIC", sellerAddress: "Melbourne VIC",
      gstRegistered: true, notes: "", paymentInstructions: "",
      lines: [
        { description: "Services", quantityMilli: 1500, unitPriceMinor: 10000, taxTreatment: "taxable" },
        { description: "GST-free item", quantityMilli: 1000, unitPriceMinor: 5000, taxTreatment: "gst-free" },
      ],
    });
    expect(calculateInvoice(draft)).toMatchObject({ subtotalMinor: 20000, gstMinor: 1500, totalMinor: 21500 });
  });

  it.each([
    ["lines[1].description: is required", "Item 2: add a description."],
    ["dueDate: cannot precede issueDate", "Check the due date. It can’t be earlier than the first date."],
    ["Something else", "Something else"],
  ])("puts %j in plain words", (error, plain) => expect(plainDocumentError(error)).toBe(plain));
});
