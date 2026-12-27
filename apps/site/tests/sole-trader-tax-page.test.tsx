import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SoleTraderTaxCalculator } from "../components/sole-trader-tax-calculator";
import { calculateSoleTrader } from "../lib/tools/sole-trader/calculate";
import {
  changePeriod, DEFAULT_SOLE_TRADER_FORM, eachDollarIn, keptFromNextThousand, putAway, readSoleTraderForm, soleTraderCsv, soleTraderFromLink, soleTraderLink, taxSteps,
  type SoleTraderForm,
} from "../lib/tools/sole-trader/form";
import { textOf } from "./support/site";

afterEach(() => { cleanup(); window.history.replaceState(null, "", "/"); });
const run = (patch: Partial<SoleTraderForm> = {}) => calculateSoleTrader(readSoleTraderForm({ ...DEFAULT_SOLE_TRADER_FORM, ...patch }).input);
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const answer = () => textOf(document.querySelector(".pay-answer-figure"));

describe("what people type", () => {
  it("turns any period into a year", () => {
    const sales = (patch: Partial<SoleTraderForm>) => readSoleTraderForm({ ...DEFAULT_SOLE_TRADER_FORM, ...patch }).input.salesCents;
    expect(sales({ sales: "2,000", salesPer: "week" })).toBe(9_600_000);
    expect(sales({ sales: "2,000", salesPer: "week", weeks: "40" })).toBe(8_000_000);
    expect([sales({ sales: "8k", salesPer: "month" }), sales({ sales: "25k", salesPer: "quarter" })]).toEqual([9_600_000, 10_000_000]);
  });
  it("shows the example in the new period, and leaves a typed amount alone", () => {
    expect(changePeriod(DEFAULT_SOLE_TRADER_FORM, "sales", "month")).toEqual({ salesPer: "month", sales: "8,250" });
    expect(changePeriod({ ...DEFAULT_SOLE_TRADER_FORM, costs: "343.75", costsPer: "week" }, "costs", "year")).toEqual({ costsPer: "year", costs: "16,500" });
    expect(changePeriod({ ...DEFAULT_SOLE_TRADER_FORM, sales: "2,000" }, "sales", "week")).toEqual({ salesPer: "week" });
  });
  it("names each mistake, and won't take more GST-free sales than sales", () => {
    const { errors, input } = readSoleTraderForm({ ...DEFAULT_SOLE_TRADER_FORM, costs: "lots", kilometres: "5,000", salesNoGst: "200,000" });
    expect(Object.keys(errors).toSorted()).toEqual(["costs", "salesNoGst"]);
    expect(input).toMatchObject({ costsCents: 0, kilometres: 5_000, salesWithoutGstCents: 9_900_000 });
  });
  it("puts everything in a link and gets it back, ignoring what it doesn't know", () => {
    const form: SoleTraderForm = { ...DEFAULT_SOLE_TRADER_FORM, sales: "3000", salesPer: "week", gst: false, year: "2024-25", psi: true };
    expect(soleTraderFromLink("#" + soleTraderLink(form))).toEqual(form);
    expect(soleTraderLink(DEFAULT_SOLE_TRADER_FORM)).toBe("");
    expect(soleTraderFromLink("#year=2021-22&salesPer=day&__proto__=1&gstCycle=month")).toEqual({ ...DEFAULT_SOLE_TRADER_FORM, gstCycle: "month" });
  });
});

describe("the breakdown", () => {
  it("splits each dollar into cents that add to 100, and to everything received", () => {
    for (const patch of [{}, { gst: false }, { wage: "60,000", loan: true }, { sales: "300k", cover: false }]) {
      const result = run(patch), parts = eachDollarIn(result);
      expect(parts.reduce((sum, part) => sum + part.share, 0)).toBe(100);
      expect(parts.reduce((sum, part) => sum + part.cents, 0)).toBe(result.received);
    }
  });
  it("adds the steps up to the bill", () => {
    for (const patch of [{}, { wage: "50,000", loan: true, super: "5000", homeHours: "300" }, { sales: "9,000", costs: "20,000", wage: "80,000" }, { sales: "18,000", costs: "2,000" }] as Partial<SoleTraderForm>[]) {
      const result = run(patch), steps = taxSteps(result);
      const at = (id: string) => steps.findIndex((step) => step.id === id);
      const sum = (from: number, to: number) => steps.slice(from, to).reduce((total, step) => total + step.cents, 0);
      expect(sum(0, at("profit"))).toBe(result.profit);
      expect(sum(at("profit"), at("taxable")) - result.tax.taxable).toBeLessThan(100);
      expect(sum(at("bracket"), at("total"))).toBe(result.tax.total);
      expect(sum(at("total"), steps.length)).toBe(result.tax.bill);
    }
  });
  it("keeps 62c of the next dollar at a $75,000 profit, after GST, tax and Medicare", () => {
    const { input } = readSoleTraderForm(DEFAULT_SOLE_TRADER_FORM);
    expect(Math.round(keptFromNextThousand(input, calculateSoleTrader(input)) / 1_000)).toBe(62);
    const before = readSoleTraderForm({ ...DEFAULT_SOLE_TRADER_FORM, includesGst: false, sales: "90,000", costs: "15,000" }).input;
    expect(Math.round(keptFromNextThousand(before, calculateSoleTrader(before)) / 1_000)).toBe(62);
  });
  it("puts away the rounded-up share of one payment", () => expect(putAway(110_000, 22)).toBe(24_200));
  it("writes a spreadsheet with plain numbers and the dates", () => {
    const csv = soleTraderCsv(DEFAULT_SOLE_TRADER_FORM, run(), 0);
    expect(csv).toContain("To set aside,21020.00");
    expect(csv).toContain("1 Mar 2027");
    expect(csv).toContain("An estimate, not tax advice");
  });
});

describe("the page", () => {
  it("answers straight away and again as sales change", () => {
    render(<SoleTraderTaxCalculator />);
    expect(answer()).toBe("22%");
    expect(screen.getByText("$21,020 over the year, or about $1,752 a month.", { selector: ".pay-answer-change" })).toBeTruthy();
    expect(screen.getByText("$242")).toBeTruthy();
    type("Customers pay you", "200,000");
    expect(answer()).toBe("31%");
  });
  it("warns at the GST threshold only when not registered", () => {
    render(<SoleTraderTaxCalculator />);
    expect(screen.queryByText(/GST threshold/)).toBeNull();
    fireEvent.click(screen.getByLabelText("Registered for GST"));
    expect(screen.getByText(/You have 21 days to register/)).toBeTruthy();
    type("Customers pay you", "74,000");
    expect(screen.getByText(/You’re \$1,000 a year below the \$75,000 GST threshold/)).toBeTruthy();
    expect(screen.queryByLabelText("Amounts include GST")).toBeNull();
    expect(screen.queryByLabelText("You report GST")).toBeNull();
  });
  it("shows what's inside a closed group, and estimates tax on a wage", () => {
    render(<SoleTraderTaxCalculator />);
    type("Wage before tax (a year)", "60000");
    expect(screen.getByText("$60,000", { selector: ".pay-group-state" })).toBeTruthy();
    expect(screen.getByText(/Leave this empty to use \$9,/)).toBeTruthy();
    expect(screen.getByText("Tax still to pay")).toBeTruthy();
  });
  it("splits GST and instalments by date once there are both", () => {
    render(<SoleTraderTaxCalculator />);
    const table = () => within(screen.getByRole("table", { name: /What you pay the ATO/ }));
    expect(table().queryByRole("columnheader", { name: "Instalment" })).toBeNull();
    expect(screen.getByText(/Expect to pay sooner next year/)).toBeTruthy();
    type("PAYG instalment each quarter", "3000");
    expect(table().getByRole("columnheader", { name: "Instalment" })).toBeTruthy();
    expect(table().getAllByText("$4,875")).toHaveLength(4);
    expect(screen.queryByText(/Expect to pay sooner next year/)).toBeNull();
  });
  it("says which entry needs fixing", () => {
    render(<SoleTraderTaxCalculator />);
    type("Business costs", "some");
    expect(screen.getByRole("alert").textContent).toContain("One entry needs fixing");
    expect(screen.getByLabelText("Business costs").getAttribute("aria-invalid")).toBe("true");
  });
  it("copies a link that opens to the same figures", async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
    vi.stubGlobal("navigator", Object.assign(Object.create(window.navigator) as Navigator, { clipboard: { writeText } }));
    render(<SoleTraderTaxCalculator />);
    type("Customers pay you", "75000");
    fireEvent.click(screen.getByRole("button", { name: "Copy a link" }));
    await screen.findByText(/Link copied/);
    vi.unstubAllGlobals();
    const link = writeText.mock.calls[0]![0];
    expect(link).toMatch(/#sales=75000$/);
    cleanup();
    window.history.replaceState(null, "", "/" + link.slice(link.indexOf("#")));
    render(<SoleTraderTaxCalculator />);
    await vi.waitFor(() => expect(screen.getByLabelText<HTMLInputElement>("Customers pay you").value).toBe("75000"));
  });
});
