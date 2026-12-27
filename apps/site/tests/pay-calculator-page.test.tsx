import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PayCalculator } from "../components/pay-calculator";
import { calculatePay } from "../lib/tools/pay/calculate";
import {
  DEFAULT_FORM, eachDollar, formFromLink, formToLink, keptFromNextThousand, paysSoFar, payslipRows, payToCsv, raiseForm, readForm, readMoney, taxTimeRows,
  type PayForm,
} from "../lib/tools/pay/form";
import { textOf } from "./support/site";

afterEach(() => { cleanup(); window.history.replaceState(null, "", "/"); });
const run = (patch: Partial<PayForm> = {}) => calculatePay(readForm({ ...DEFAULT_FORM, ...patch }).input);
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const answer = () => textOf(document.querySelector(".pay-answer-figure"));

describe("what people type", () => {
  it("reads money the ways people write it", () => {
    expect(["90,000", "$90000.50", "90k", "82.5k", "", " 1 200 "].map(readMoney)).toEqual([9_000_000, 9_000_050, 9_000_000, 8_250_000, 0, 120_000]);
    expect(["-5", "abc", "1.234", "99999999k"].map(readMoney)).toEqual([null, null, null, null]);
  });
  it("counts a mistake as nothing and names the field", () => {
    const { input, errors } = readForm({ ...DEFAULT_FORM, sacrifice: "lots", under5: "1.5", overtime: [{ hours: "x", per: "week", kind: "2", rate: "", weeks: "", paysSuper: false }] });
    expect(input).toMatchObject({ superSacrificeCents: 0, under5: 0, overtime: [] });
    expect(Object.keys(errors).toSorted()).toEqual(["overtime-0", "sacrifice", "under5"]);
  });
  it("takes a bonus as a share of base pay", () => {
    expect(run({ amount: "100k", bonus: "10", bonusPer: "percent" }).bonusPay).toBe(1_000_000);
    expect(run({ amount: "112,000", includesSuper: true, bonus: "10", bonusPer: "percent" }).bonusPay).toBe(1_000_000);
  });
  it("puts everything in a link and gets it back, ignoring what it doesn't know", () => {
    const form: PayForm = { ...DEFAULT_FORM, amount: "42.50", per: "hour", cover: false, year: "2024-25", overtime: [{ hours: "4", per: "week", kind: "rate", rate: "60", weeks: "10", paysSuper: true }] };
    expect(formFromLink("#" + formToLink(form))).toEqual(form);
    expect(formToLink(DEFAULT_FORM)).toBe("");
    expect(formFromLink("#year=1999-00&per=second&__proto__=1&toString=2&cycle=week")).toEqual({ ...DEFAULT_FORM, cycle: "week" });
  });
});

describe("the breakdown", () => {
  it("splits each dollar into cents that add to 100", () => {
    for (const patch of [{}, { loan: true, sacrifice: "5000" }, { amount: "18,200" }, { amount: "350k", cover: false }, { status: "working-holiday" as const }]) {
      const parts = eachDollar(run(patch));
      expect(parts.reduce((sum, part) => sum + part.share, 0)).toBe(100);
    }
    expect(eachDollar(run({ amount: "0" }))).toEqual([]);
  });
  it("adds each column up to what lands in the account", () => {
    const rows = payslipRows(run({ loan: true, sacrifice: "5000", afterTax: "1000", bonus: "10000" }));
    const at = (id: string) => rows.find((row) => row.id === id)!.values;
    for (const key of ["week", "fortnight", "month", "year"] as const)
      expect(Math.abs(["gross", "before", "tax", "loan", "after"].reduce((sum, id) => sum + at(id)[key], 0) - at("net")[key])).toBeLessThan(200);
  });
  it("adds the tax-time steps up to the refund", () => {
    const result = run({ amount: "20,000", loan: true, investments: "3000", franking: "900", work: "2000" });
    const rows = taxTimeRows(result);
    const from = rows.findIndex((row) => row.id === "bracket");
    expect(rows.slice(from).filter((row) => row.id !== "total").reduce((sum, row) => sum + row.cents, 0)).toBe(-result.taxTime.refund);
  });
  it("keeps 68c of the next dollar in the 30% bracket", () => {
    const { input } = readForm(DEFAULT_FORM);
    expect(keptFromNextThousand(input, calculatePay(input))).toBe(68_000);
  });
  it("counts pays inside the income year only", () => {
    expect(paysSoFar("2026-27", "fortnight", "2026-07-09", "2026-12-24")).toBe(13);
    expect(paysSoFar("2026-27", "month", "2026-07-31", "2027-02-28")).toBe(8);
    expect(paysSoFar("2026-27", "week", "2026-06-30", "2026-12-24")).toBeNull();
    expect(paysSoFar("2026-27", "week", "", "2026-12-24")).toBeNull();
  });
  it("writes a spreadsheet with plain numbers", () => {
    const csv = payToCsv(DEFAULT_FORM, run());
    expect(csv).toContain('"$90,000 a year"');
    expect(csv).toMatch(/In your account,[\d.]+,[\d.]+,[\d.]+,[\d.]+\r\n/);
    expect(csv).toContain("An estimate, not tax advice");
  });
});

describe("the page", () => {
  it("answers straight away and again as the pay changes", () => {
    render(<PayCalculator />);
    const before = answer();
    expect(before).toBe("$2,717.54");
    type("Your pay", "120,000");
    expect(answer()).not.toBe(before);
    fireEvent.click(screen.getByRole("radio", { name: "Monthly" }));
    expect(screen.getByRole("heading", { name: "In your account each month" })).toBeTruthy();
  });
  it("asks for hours only when pay is hourly, and for the main job only in a second one", () => {
    render(<PayCalculator />);
    expect(screen.queryByLabelText("Hours a week")).toBeNull();
    type("Paid", "hour");
    type("Your pay", "40");
    type("Hours a week", "20");
    expect(screen.getByText("That’s about $41,600 a year.")).toBeTruthy();
    type("Tax situation", "second-job");
    expect(screen.getByText(/Add your main job’s pay above/)).toBeTruthy();
    type(/Pay from your main job/, "60000");
    expect(screen.queryByText(/Add your main job’s pay above/)).toBeNull();
  });
  it("keeps one pay beside another, and each rise starts from the kept pay", () => {
    render(<PayCalculator />);
    expect(screen.queryByRole("heading", { name: "Side by side" })).toBeNull();
    press("+5%");
    expect(screen.getByLabelText<HTMLInputElement>("Your pay").value).toBe("94,500");
    press("+10%");
    expect(screen.getByLabelText<HTMLInputElement>("Your pay").value).toBe("99,000");
    const table = within(screen.getByRole("table", { name: /The pay you kept/ }));
    expect(table.getByText("$90,000 a year")).toBeTruthy();
    expect(table.getAllByText(/more$/).length).toBeGreaterThan(3);
    press("Go back to the kept pay");
    expect(screen.getByLabelText<HTMLInputElement>("Your pay").value).toBe("90,000");
    expect(screen.queryByRole("table", { name: /The pay you kept/ })).toBeNull();
    press("Compare with another pay");
    expect(screen.getAllByText("The same as the pay you kept", { exact: false }).length).toBeGreaterThan(0);
  });
  it("says which entry needs fixing", () => {
    render(<PayCalculator />);
    type("Your pay", "ninety");
    expect(screen.getByRole("alert").textContent).toContain("One entry needs fixing");
    expect(screen.getByLabelText("Your pay").getAttribute("aria-invalid")).toBe("true");
  });
  it("shows what's inside a closed group, and warns about the surcharge", () => {
    render(<PayCalculator />);
    type("Your pay", "130000");
    expect(screen.getByText(/Without it you’d pay a \$1,612.50 Medicare levy surcharge/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("I have private hospital cover all year"));
    expect(screen.getByText("No hospital cover")).toBeTruthy();
    press("Use the rest of the cap");
    expect(screen.getByText("$16,900 before tax")).toBeTruthy();
  });
  it("adds and removes overtime", () => {
    render(<PayCalculator />);
    press("Add overtime");
    type("Hours", "5");
    expect(screen.getByText(/^\$[\d,.]+ a year$/, { selector: ".pay-group-state" })).toBeTruthy();
    press("Remove overtime 1");
    expect(screen.queryByLabelText("Hours")).toBeNull();
  });
  it("copies a link that opens to the same figures", async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
    vi.stubGlobal("navigator", Object.assign(Object.create(window.navigator) as Navigator, { clipboard: { writeText } }));
    render(<PayCalculator />);
    type("Your pay", "75000");
    press("Copy a link");
    await screen.findByText(/Link copied/);
    vi.unstubAllGlobals();
    const link = writeText.mock.calls[0]![0];
    expect(link).toMatch(/#amount=75000$/);
    cleanup();
    window.history.replaceState(null, "", "/" + link.slice(link.indexOf("#")));
    render(<PayCalculator />);
    await vi.waitFor(() => expect(screen.getByLabelText<HTMLInputElement>("Your pay").value).toBe("75000"));
  });
});

it("raises a pay by a percentage to the cent", () => {
  expect(raiseForm({ ...DEFAULT_FORM, amount: "33.33" }, 3).amount).toBe("34.33");
});
