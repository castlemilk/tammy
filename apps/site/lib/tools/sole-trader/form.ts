/** What the visitor types, turned into sums and back into a link. Nothing here leaves the browser. */
import { australianShortDate } from "../calculations";
import { formFromParams, formParams, money, MONEY_ERROR, plainAmount, readMoney, readNumber, shareDollar, toCsv } from "../calculator-form";
import { calculateSoleTrader, type SoleTraderInput, type SoleTraderResult } from "./calculate";
import { dueDates } from "./due-dates";
import { DEFAULT_SOLE_TRADER_YEAR, SOLE_TRADER_YEARS } from "./rates";

export type SalesPer = "year" | "quarter" | "month" | "week";
const PER: readonly SalesPer[] = ["year", "quarter", "month", "week"];
const CHOICES = { year: SOLE_TRADER_YEARS, salesPer: PER, costsPer: PER, gstCycle: ["quarter", "month", "year"] } as const;
type Choices = { readonly [K in keyof typeof CHOICES]: (typeof CHOICES)[K][number] };

const TEXT = {
  sales: "99,000", costs: "16,500", weeks: "48", salesNoGst: "", costsNoGst: "", kilometres: "", homeHours: "", pastLosses: "",
  wage: "", wageTax: "", work: "", other: "", deductions: "", super: "", instalment: "", taken: "", partnerIncome: "", children: "",
  payment: "1,100",
};
const SWITCHES = { gst: true, includesGst: true, lossTest: false, psi: false, loan: false, cover: true, senior: false, partner: false };
export type SoleTraderForm = Choices & { readonly [K in keyof typeof TEXT]: string } & { readonly [K in keyof typeof SWITCHES]: boolean };
type TextKey = keyof typeof TEXT;

export const DEFAULT_SOLE_TRADER_FORM: SoleTraderForm = {
  year: DEFAULT_SOLE_TRADER_YEAR, salesPer: "year", costsPer: "year", gstCycle: "quarter", ...TEXT, ...SWITCHES,
};
export type SoleTraderErrors = Partial<Record<TextKey, string>>;

export interface ReadForm {
  readonly input: SoleTraderInput; readonly errors: SoleTraderErrors;
  readonly instalmentCents: number; readonly paymentCents: number;
}

export function readSoleTraderForm(form: SoleTraderForm): ReadForm {
  const errors: SoleTraderErrors = {};
  const dollars = (key: TextKey) => {
    const cents = readMoney(form[key]);
    if (cents === null) errors[key] = MONEY_ERROR;
    return cents ?? 0;
  };
  const number = (key: TextKey, most: number, whole = false) => {
    const value = readNumber(form[key], most, whole);
    if (value === null) errors[key] = `Use a ${whole ? "whole " : ""}number from 0 to ${most.toLocaleString("en-AU")}.`;
    return value ?? 0;
  };
  const weekly = form.salesPer === "week" || form.costsPer === "week";
  const weeks = weekly ? number("weeks", 52) : 0;
  const yearly = (key: "sales" | "costs", per: SalesPer) => Math.round(dollars(key) * { year: 1, quarter: 4, month: 12, week: weeks }[per]);
  const salesCents = yearly("sales", form.salesPer), costsCents = yearly("costs", form.costsPer);
  /** Part of an amount above, so it can't be more than all of it. */
  const part = (key: "salesNoGst" | "costsNoGst", whole: number, name: string) => {
    if (!form.gst) return 0;
    const cents = dollars(key);
    if (cents > whole) errors[key] = `This can’t be more than your ${name} for the year, ${money(whole)}.`;
    return Math.min(cents, whole);
  };
  const wageCents = dollars("wage");
  return {
    input: {
      year: form.year, salesCents, costsCents, gstRegistered: form.gst, amountsIncludeGst: form.includesGst,
      salesWithoutGstCents: part("salesNoGst", salesCents, "sales"), costsWithoutGstCents: part("costsNoGst", costsCents, "costs"),
      kilometres: number("kilometres", 200_000), homeHours: number("homeHours", 8_784), pastLossesCents: dollars("pastLosses"),
      passesLossTest: form.lossTest, personalServices: form.psi,
      wageCents, wageWithheldCents: form.wageTax.trim() === "" ? null : dollars("wageTax"), workExpensesCents: wageCents > 0 ? dollars("work") : 0,
      otherIncomeCents: dollars("other"), otherDeductionsCents: dollars("deductions"), superCents: dollars("super"),
      studyLoan: form.loan, takenByClientsCents: dollars("taken"),
      hospitalCover: form.cover, senior: form.senior,
      partner: form.partner, partnerIncomeCents: form.partner ? dollars("partnerIncome") : 0, children: number("children", 12, true),
    },
    instalmentCents: dollars("instalment"), paymentCents: dollars("payment"), errors,
  };
}

/** The example amounts follow the period they're shown in. Anything typed stays as it is. */
export function changePeriod(form: SoleTraderForm, name: "sales" | "costs", per: SalesPer): Partial<SoleTraderForm> {
  const example = (period: SalesPer) =>
    money(Math.round(readMoney(DEFAULT_SOLE_TRADER_FORM[name])! / { year: 1, quarter: 4, month: 12, week: readNumber(form.weeks, 52) || 48 }[period])).replace("$", "");
  const now = `${name}Per` as const;
  return { [now]: per, ...(form[name] === example(form[now]) ? { [name]: example(per) } : {}) };
}

export const soleTraderLink = (form: SoleTraderForm): string => formParams(form, DEFAULT_SOLE_TRADER_FORM).toString();
export const soleTraderFromLink = (fragment: string): SoleTraderForm =>
  formFromParams(new URLSearchParams(fragment.replace(/^#/, "")), DEFAULT_SOLE_TRADER_FORM, CHOICES);

/** How much of one payment to put away, in cents, at the rounded-up rate. */
export const putAway = (paymentCents: number, percent: number): number => Math.round((paymentCents * percent) / 100);

/** What's left of the next $1,000 a customer pays, in cents. */
export function keptFromNextThousand(input: SoleTraderInput, now: SoleTraderResult): number {
  const typed = input.gstRegistered && !input.amountsIncludeGst ? 100_000 / 1.1 : 100_000;
  return calculateSoleTrader({ ...input, salesCents: input.salesCents + Math.round(typed) }).kept - now.kept;
}

/** What a super contribution takes off the year's tax, in cents. */
export const savedBySuper = (input: SoleTraderInput, now: SoleTraderResult): number =>
  input.superCents === 0 ? 0 : calculateSoleTrader({ ...input, superCents: 0 }).tax.total - now.tax.total;

/** Where each dollar customers pay goes. */
export function eachDollarIn(result: SoleTraderResult) {
  const { tax } = result;
  const bill = Math.max(0, tax.bill);
  // Tax already taken from a wage covers its share of each line, so the bill is split in the same proportions.
  const share = (cents: number) => (tax.total > 0 ? Math.round((bill * cents) / tax.total) : 0);
  const medicare = share(tax.medicare + tax.surcharge), loan = share(tax.loan);
  return shareDollar([
    { id: "yours", label: "Yours to keep", cents: result.kept },
    { id: "costs", label: "Business costs", cents: result.costsPaid },
    { id: "gst", label: "GST to pay", cents: result.gst.net },
    { id: "tax", label: "Income tax", cents: bill - medicare - loan },
    { id: "medicare", label: tax.surcharge > 0 ? "Medicare levy and surcharge" : "Medicare levy", cents: medicare },
    { id: "loan", label: "Study loan", cents: loan },
  ]);
}

export interface Step { readonly id: string; readonly label: string; readonly cents: number; readonly kind?: "total" }
/** The year's tax, one step at a time. Costs are negative, so the column adds up as it reads. */
export function taxSteps(result: SoleTraderResult): readonly Step[] {
  const { input, tax, loss } = result;
  const steps: readonly Step[] = [
    { id: "sales", label: input.gstRegistered ? "Sales, without GST" : "Sales", cents: result.sales },
    { id: "costs", label: input.gstRegistered ? "Costs, without GST" : "Costs", cents: -result.costs },
    { id: "car", label: "Car, at the set rate", cents: -result.carClaim },
    { id: "home", label: "Working from home, at the set rate", cents: -result.homeClaim },
    { id: "profit", label: result.profit < 0 ? "Business loss" : "Business profit", cents: result.profit, kind: "total" },
    { id: "held", label: "Loss kept for a later year", cents: loss.made - loss.used },
    { id: "past", label: "Earlier losses used", cents: -loss.pastUsed },
    { id: "wage", label: "Wage", cents: input.wageCents },
    { id: "other", label: "Other income", cents: input.otherIncomeCents },
    { id: "deductions", label: "Deductions", cents: -tax.deductions },
    { id: "super", label: "Super you claim", cents: -tax.superDeducted },
    { id: "excess", label: "Super over the cap", cents: tax.superOverCap },
    { id: "taxable", label: "Taxable income", cents: tax.taxable, kind: "total" },
    { id: "bracket", label: "Income tax on that", cents: tax.bracketTax },
    ...tax.offsets.map((offset) => ({ id: offset.label, label: offset.label, cents: -offset.cents })),
    { id: "unused", label: "Offsets you can’t use", cents: tax.offsets.reduce((sum, offset) => sum + offset.cents, 0) - tax.offsetsUsed },
    { id: "medicare", label: "Medicare levy", cents: tax.medicare },
    { id: "surcharge", label: "Medicare levy surcharge", cents: tax.surcharge },
    { id: "loan", label: "Study loan repayment", cents: tax.loan },
    { id: "total", label: "Tax for the year", cents: tax.total, kind: "total" },
    { id: "withheld", label: "Taken from your wage", cents: -tax.wageWithheld },
    { id: "taken", label: "Taken by clients", cents: -input.takenByClientsCents },
  ];
  return steps.filter((step) => step.cents !== 0 || ["sales", "profit", "taxable", "medicare", "total"].includes(step.id));
}

export function soleTraderCsv(form: SoleTraderForm, result: SoleTraderResult, instalmentCents: number): string {
  return toCsv([
    ["Tammy sole trader tax calculator", `${form.year} income year`],
    ["An estimate, not tax advice"],
    [],
    ["Set aside (AUD)", "Year"],
    ["Paid to you", plainAmount(result.received)],
    ["GST to pay", plainAmount(result.gst.net)],
    ["Tax still to pay", plainAmount(Math.max(0, result.tax.bill))],
    ["To set aside", plainAmount(result.setAside)],
    ["Share of each payment", `${result.percent}%`],
    ["Left after costs, GST and tax", plainAmount(result.kept)],
    [],
    ["How the tax works out (AUD)", "Year"],
    ...taxSteps(result).map((step) => [step.label, plainAmount(step.cents)]),
    [result.tax.bill >= 0 ? "Tax still to pay" : "Refund", plainAmount(Math.abs(result.tax.bill))],
    [],
    ["Falls due", "What", "GST (AUD)", "PAYG instalment (AUD)", "Total (AUD)"],
    ...dueDates(result, form.gstCycle, instalmentCents)
      .map((due) => [due.date ? australianShortDate(due.date) : due.when ?? "", `${due.label}: ${due.covers}`, plainAmount(due.gst), plainAmount(due.instalment), plainAmount(due.total)]),
  ]);
}
