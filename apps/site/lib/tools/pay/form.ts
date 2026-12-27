/** What the visitor types, turned into sums and back into a link. Nothing here leaves the browser. */
import { formFromParams, formParams, money, MONEY_ERROR, plainAmount, readMoney, readNumber, shareDollar, toCsv } from "../calculator-form";
import { calculatePay, perYear, type EmployerType, type Overtime, type PayCycle, type PayInput, type PayResult, type Payslip } from "./calculate";
import { DEFAULT_PAY_YEAR, PAY_YEARS, type PayYear } from "./rates";

export { money, readMoney } from "../calculator-form";
export type Per = "year" | "month" | "fortnight" | "week";
export interface OvertimeRow {
  readonly hours: string; readonly per: Per;
  /** Times the ordinary rate, or "rate" to use the dollar figure. */
  readonly kind: "1" | "1.5" | "2" | "2.5" | "rate";
  readonly rate: string; readonly weeks: string; readonly paysSuper: boolean;
}

const CHOICES = {
  year: PAY_YEARS,
  per: ["year", "month", "fortnight", "week", "day", "hour"],
  cycle: ["week", "fortnight", "month"],
  status: ["resident", "second-job", "foreign", "working-holiday", "no-tfn"],
  bonusPer: ["year", "month", "fortnight", "week", "percent"],
  sacrificePer: ["year", "month", "fortnight", "week", "percent"],
  allowancePer: ["year", "month", "fortnight", "week"],
  taxFreePer: ["year", "month", "fortnight", "week"],
  afterTaxPer: ["year", "month", "fortnight", "week"],
  packagedPer: ["year", "month", "fortnight", "week"],
  otherPer: ["year", "month", "fortnight", "week"],
  employer: ["none", "hospital", "charity"],
  medicare: ["none", "half", "full"],
} as const;

type Choices = { readonly [K in keyof typeof CHOICES]: (typeof CHOICES)[K][number] };

const TEXT = {
  amount: "90,000", hours: "38", days: "5", fullTimeHours: "38", unpaidWeeks: "", leaveWeeks: "", mainJob: "",
  bonus: "", allowance: "", taxFree: "", superRate: "", sacrifice: "", afterTax: "", spouseSuper: "", unusedCap: "",
  carCost: "", carValue: "", packaged: "", other: "", reportable: "",
  work: "", deductions: "", investments: "", franking: "", rent: "", rentCosts: "", gains: "", business: "", businessCosts: "", offsets: "",
  partnerIncome: "", under5: "", from5: "", from13: "", care: "100", childSupportIn: "", childSupportOut: "",
};
const SWITCHES = {
  includesSuper: false, loan: false, partTime: false, longYear: false, bonusSuper: false, bonusToSuper: false, allowanceSuper: false,
  superNoLimit: false, electric: false, smallBusiness: true, cover: true, senior: false, partner: false, family: false,
};
export type TextKey = keyof typeof TEXT;
export type SwitchKey = keyof typeof SWITCHES;
export type ChoiceKey = keyof Choices;
export type PayForm = Choices & { readonly [K in TextKey]: string } & { readonly [K in SwitchKey]: boolean } & { readonly overtime: readonly OvertimeRow[] };

export const DEFAULT_FORM: PayForm = {
  year: DEFAULT_PAY_YEAR, per: "year", cycle: "fortnight", status: "resident", bonusPer: "year", sacrificePer: "year",
  allowancePer: "year", taxFreePer: "year", afterTaxPer: "year", packagedPer: "year", otherPer: "year", employer: "none", medicare: "none",
  ...TEXT, ...SWITCHES, overtime: [],
};
export const MAX_OVERTIME = 6;
export const NEW_OVERTIME: OvertimeRow = { hours: "", per: "week", kind: "1.5", rate: "", weeks: "", paysSuper: false };

export type FormErrors = Partial<Record<TextKey | `overtime-${number}`, string>>;

export function readForm(form: PayForm): { input: PayInput; errors: FormErrors } {
  const errors: FormErrors = {};
  const weeksInYear = form.longYear ? 365.25 / 7 : 52;
  const money = (key: TextKey) => {
    const cents = readMoney(form[key]);
    if (cents === null) errors[key] = MONEY_ERROR;
    return cents ?? 0;
  };
  const number = (key: TextKey, most: number, fallback = 0, whole = false) => {
    if (form[key].trim() === "") return fallback;
    const value = readNumber(form[key], most, whole);
    if (value === null) errors[key] = `Use a ${whole ? "whole " : ""}number from 0 to ${most}.`;
    return value ?? fallback;
  };
  const yearly = (key: TextKey, per: Per | "percent") => (per === "percent" ? 0 : perYear(money(key), per, weeksInYear));
  const percent = (key: TextKey, per: Per | "percent") => (per === "percent" ? number(key, 100) : 0);

  const overtime = form.overtime.flatMap((row, index): Overtime[] => {
    const hours = readNumber(row.hours, 400), weeks = readNumber(row.weeks, 53), rate = readMoney(row.rate);
    if (hours === null || weeks === null || rate === null) {
      errors[`overtime-${index}`] = "Check this line’s hours, rate and weeks.";
      return [];
    }
    return hours === 0 ? [] : [{
      hours, per: row.per, multiple: row.kind === "rate" ? null : Number(row.kind), rateCents: rate,
      weeks: row.weeks.trim() === "" ? null : weeks, paysSuper: row.paysSuper,
    }];
  });

  const amountCents = money("amount");
  const base = {
    year: form.year as PayYear, amountCents, per: form.per, cycle: form.cycle as PayCycle, weeksInYear,
    hoursPerWeek: number("hours", 168, 38), daysPerWeek: number("days", 7, 5), fullTimeHours: number("fullTimeHours", 168, 38),
    unpaidWeeks: number("unpaidWeeks", 52), purchasedLeaveWeeks: number("leaveWeeks", 52), partTime: form.partTime,
    includesSuper: form.includesSuper, status: form.status, studyLoan: form.loan,
    mainJobCents: form.status === "second-job" ? money("mainJob") : 0, overtime,
    bonusCents: yearly("bonus", form.bonusPer), bonusRegular: form.bonusPer !== "year" && form.bonusPer !== "percent",
    bonusToSuper: form.bonusToSuper, bonusIncludesSuper: form.bonusSuper,
    allowanceTaxableCents: yearly("allowance", form.allowancePer), allowanceTaxFreeCents: yearly("taxFree", form.taxFreePer),
    allowancePaysSuper: form.allowanceSuper,
    superRate: form.superRate.trim() === "" ? null : number("superRate", 100) / 100, superStopsAtMaximum: !form.superNoLimit,
    superSacrificeCents: yearly("sacrifice", form.sacrificePer), superSacrificePercent: percent("sacrifice", form.sacrificePer),
    superAfterTaxCents: yearly("afterTax", form.afterTaxPer), superForSpouseCents: form.partner ? money("spouseSuper") : 0, unusedCapCents: money("unusedCap"),
    carCostCents: money("carCost"), carValueCents: money("carValue"), carElectric: form.electric,
    packagedCents: form.employer === "none" ? 0 : yearly("packaged", form.packagedPer), employer: form.employer as EmployerType,
    otherSacrificeCents: yearly("other", form.otherPer), reportableCents: money("reportable"),
    workExpensesCents: money("work"), otherDeductionsCents: money("deductions"), investmentIncomeCents: money("investments"), frankingCents: money("franking"),
    rentCents: money("rent"), rentCostsCents: money("rentCosts"), capitalGainCents: money("gains"),
    businessIncomeCents: money("business"), businessCostsCents: money("businessCosts"), smallBusiness: form.smallBusiness, otherOffsetsCents: money("offsets"),
    hospitalCover: form.cover, medicare: form.medicare, senior: form.senior,
    partner: form.partner, partnerIncomeCents: form.partner ? money("partnerIncome") : 0,
    under5: number("under5", 12, 0, true), from5: number("from5", 12, 0, true), from13: number("from13", 12, 0, true),
    familyBenefit: form.family, care: number("care", 100, 100, true),
    childSupportReceivedCents: money("childSupportIn"), childSupportPaidCents: money("childSupportOut"),
  } satisfies PayInput;
  if (form.bonusPer !== "percent") return { input: base, errors };
  // A percentage bonus is a share of base pay, so base pay has to be worked out first.
  const share = percent("bonus", "percent");
  return { input: { ...base, bonusCents: Math.round((calculatePay({ ...base, bonusCents: 0, overtime: [] }).basePay * share) / 100) }, errors };
}

/** A link holds only what differs from the starting form. */
export function formToLink(form: PayForm): string {
  const params = formParams(form, DEFAULT_FORM);
  const overtime = form.overtime.filter((row) => row.hours.trim() !== "");
  if (overtime.length > 0)
    params.set("overtime", overtime.map((row) => [row.hours, row.per, row.kind, row.rate, row.weeks, row.paysSuper ? "1" : "0"].join("~")).join("!"));
  return params.toString();
}
/** Read a link back, ignoring anything it doesn't recognise. */
export function formFromLink(fragment: string): PayForm {
  const params = new URLSearchParams(fragment.replace(/^#/, ""));
  const overtime = (params.get("overtime") ?? "").split("!").filter(Boolean).slice(0, MAX_OVERTIME).map((text): OvertimeRow => {
    const [hours = "", per = "", kind = "", rate = "", weeks = "", paysSuper = ""] = text.split("~");
    return {
      hours: hours.slice(0, 8), rate: rate.slice(0, 12), weeks: weeks.slice(0, 5), paysSuper: paysSuper === "1",
      per: (CHOICES.allowancePer as readonly string[]).includes(per) ? (per as Per) : "week",
      kind: ["1", "1.5", "2", "2.5", "rate"].includes(kind) ? (kind as OvertimeRow["kind"]) : "1.5",
    };
  });
  return { ...formFromParams(params, DEFAULT_FORM, CHOICES), overtime };
}

/** The four ways a pay is set up. Each one asks only for what it needs. */
export type PayKind = "salary" | "part" | "hour" | "day";
export const payKind = (form: PayForm): PayKind =>
  (form.per === "hour" || form.per === "day" ? form.per : form.partTime && form.per === "year" ? "part" : "salary");

/** How many times a year each period is paid, for the hours and days in the form. */
const timesAYear = (form: PayForm, per: PayForm["per"]) =>
  ({ year: 1, month: 12, fortnight: 26, week: 52, day: 52 * (readNumber(form.days, 7) || 5), hour: 52 * (readNumber(form.hours, 168) || 38) })[per];
/** Outside these, in dollars, a figure was plainly typed for some other period. */
const LIKELY: Record<PayForm["per"], readonly [number, number]> =
  { year: [1_000, Infinity], month: [100, Infinity], fortnight: [50, Infinity], week: [25, Infinity], day: [0, 5_000], hour: [0, 500] };
const exampleIn = (form: PayForm, per: PayForm["per"]) => money(Math.round(readMoney(DEFAULT_FORM.amount)! / timesAYear(form, per))).replace("$", "");

/**
 * Change how often a pay is counted. The example, or a figure that can't be right for the new period
 * ($90,000 an hour), turns into the same pay in that period. Anything else stays as it was typed.
 */
export function changePer(form: PayForm, per: PayForm["per"]): Partial<PayForm> {
  const cents = readMoney(form.amount);
  if (!cents || per === form.per) return { per };
  if (form.amount === exampleIn(form, form.per)) return { per, amount: exampleIn(form, per) };
  const [least, most] = LIKELY[per];
  if (cents >= least * 100 && cents <= most * 100) return { per };
  const same = (cents * timesAYear(form, form.per)) / timesAYear(form, per);
  return { per, amount: money(per === "year" ? Math.round(same / 100) * 100 : Math.round(same)).replace("$", "") };
}
export function changeKind(form: PayForm, kind: PayKind): Partial<PayForm> {
  if (kind === "hour" || kind === "day") return changePer(form, kind);
  const hours = kind === "part" && form.hours === form.fullTimeHours ? { hours: "30" } : {};
  const stays = kind === "salary" && form.per !== "hour" && form.per !== "day";
  return { ...(stays ? {} : changePer(form, "year")), partTime: kind === "part", ...hours };
}

const PER_WORDS = { year: "a year", month: "a month", fortnight: "a fortnight", week: "a week", day: "a day", hour: "an hour" } as const;
/** "$90,000 a year": how a pay is named when two sit side by side. */
export function payName(form: PayForm): string {
  const cents = readMoney(form.amount) ?? 0;
  return `${money(cents)} ${PER_WORDS[form.per]}`;
}
/** Raise the typed amount by a percentage, to the cent, for the pay rise keys. */
export function raiseForm(form: PayForm, percent: number): PayForm {
  const cents = readMoney(form.amount) ?? 0;
  return { ...form, amount: money(Math.round(cents * (1 + percent / 100))).replace("$", "") };
}

/** What's left of the next $1,000 a year of ordinary pay, in cents. */
export function keptFromNextThousand(input: PayInput, now: PayResult): number {
  const more = calculatePay({ ...input, allowanceTaxableCents: input.allowanceTaxableCents + 100_000 });
  return more.taxTime.takeHome - now.taxTime.takeHome;
}

export interface DollarPart { readonly id: "yours" | "packaged" | "tax" | "medicare" | "loan"; readonly label: string; readonly cents: number; readonly share: number }
/** Where each dollar earned this year goes. Shares are whole cents that always add to 100. */
export function eachDollar(result: PayResult): readonly DollarPart[] {
  const { taxTime } = result;
  const earned = result.grossPay + result.input.mainJobCents + taxTime.otherIncome - taxTime.franking;
  const packaged = earned - taxTime.takeHome - taxTime.total;
  const parts = [
    { id: "yours", label: "Yours to spend", cents: taxTime.takeHome },
    { id: "packaged", label: "Packaged or into super", cents: packaged },
    { id: "tax", label: "Income tax", cents: taxTime.incomeTax - taxTime.franking },
    { id: "medicare", label: taxTime.surcharge > 0 ? "Medicare levy and surcharge" : "Medicare levy", cents: taxTime.medicare + taxTime.surcharge },
    { id: "loan", label: "Study loan", cents: taxTime.loan },
  ] as const;
  return shareDollar(parts);
}

export interface PayRow { readonly id: string; readonly label: string; readonly kind?: "total" | "aside"; readonly values: Record<PayCycle | "year", number> }
/** The payslip, line by line, for each pay cycle and the whole year. */
export function payslipRows(result: PayResult): readonly PayRow[] {
  const { payslips, input } = result;
  const own = payslips[input.cycle];
  const row = (id: string, label: string, read: (slip: Payslip) => number, bonus: number, kind?: PayRow["kind"]): PayRow => ({
    id, label, ...(kind ? { kind } : {}),
    values: { week: read(payslips.week), fortnight: read(payslips.fortnight), month: read(payslips.month), year: Math.round(read(own) * own.pays) + bonus },
  });
  const rows = [
    row("gross", "Pay before tax", (slip) => slip.gross, own.bonus?.gross ?? 0),
    row("before", "Taken before tax", (slip) => -slip.beforeTax, 0),
    row("tax", "Tax withheld", (slip) => -slip.tax, -(own.bonus?.tax ?? 0)),
    row("loan", "Study loan", (slip) => -slip.loan, -(own.bonus?.loan ?? 0)),
    row("after", "Taken after tax", (slip) => -slip.afterTax, 0),
    row("net", "In your account", (slip) => slip.net, own.bonus?.net ?? 0, "total"),
    row("super", "Employer super, on top", (slip) => slip.super, 0, "aside"),
  ];
  // Pays are rounded to the cent, so take the year's fixed lines from the source and let the total add up to them.
  const yearly: Record<string, number> = { gross: result.grossPay, super: result.super.employer };
  let sum = 0;
  const exact = rows.map((item) => {
    const year = item.id === "net" ? sum : yearly[item.id] ?? item.values.year;
    if (item.id !== "net") sum += year;
    return { ...item, values: { ...item.values, year } };
  });
  return exact.filter((item) => ["gross", "tax", "net", "super"].includes(item.id) || Object.values(item.values).some((value) => value !== 0));
}

/** The year's tax, one step at a time. Costs are negative, so the column adds up as it reads. */
export function taxTimeRows(result: PayResult): readonly { readonly id: string; readonly label: string; readonly cents: number; readonly kind?: "total" }[] {
  const { taxTime } = result;
  const salary = taxTime.income - taxTime.otherIncome - result.super.overCap;
  return [
    { id: "salary", label: "Taxable pay", cents: salary },
    { id: "other", label: "Other income", cents: taxTime.otherIncome },
    { id: "excess", label: "Super over the cap", cents: result.super.overCap },
    { id: "deductions", label: taxTime.standardDeduction && taxTime.deductions === 100_000 ? "Standard deduction" : "Deductions", cents: -taxTime.deductions },
    { id: "taxable", label: "Taxable income", cents: taxTime.taxable, kind: "total" as const },
    { id: "bracket", label: "Income tax on that", cents: taxTime.bracketTax },
    ...taxTime.offsets.map((offset) => ({ id: offset.label, label: offset.label, cents: -offset.cents })),
    { id: "unused", label: "Offsets you can’t use", cents: taxTime.offsets.reduce((sum, offset) => sum + offset.cents, 0) - taxTime.offsetsUsed },
    { id: "medicare", label: "Medicare levy", cents: taxTime.medicare },
    { id: "surcharge", label: "Medicare levy surcharge", cents: taxTime.surcharge },
    { id: "loan", label: "Study loan repayment", cents: taxTime.loan },
    { id: "franking", label: "Franking credits", cents: -taxTime.franking },
    { id: "total", label: "Tax for the year", cents: taxTime.total, kind: "total" as const },
    { id: "withheld", label: "Already withheld", cents: -taxTime.withheld },
  ].filter((row) => row.cents !== 0 || ["taxable", "total", "medicare"].includes(row.id));
}

/** Pays received from the first pay day up to a date, both inside the income year. */
export function paysSoFar(year: PayYear, cycle: PayCycle, first: string, to: string): number | null {
  const day = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? Date.parse(`${iso}T00:00:00Z`) / 86_400_000 : Number.NaN);
  const start = Number(year.slice(0, 4));
  const from = day(first), until = day(to);
  if (!Number.isFinite(from) || !Number.isFinite(until) || until < from) return null;
  if (from < day(`${start}-07-01`) || until > day(`${start + 1}-06-30`)) return null;
  if (cycle !== "month") return Math.floor((until - from) / (cycle === "week" ? 7 : 14)) + 1;
  const [fromYear, fromMonth, fromDay] = first.split("-").map(Number) as [number, number, number];
  const [toYear, toMonth, toDay] = to.split("-").map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(toYear, toMonth, 0)).getUTCDate();
  return (toYear - fromYear) * 12 + toMonth - fromMonth + (toDay >= Math.min(fromDay, lastDay) ? 1 : 0);
}

export function payToCsv(form: PayForm, result: PayResult): string {
  const plain = plainAmount;
  return toCsv([
    ["Tammy pay calculator", payName(form), `${form.year} income year`],
    ["An estimate, not tax advice"],
    [],
    ["Each pay (AUD)", "Week", "Fortnight", "Month", "Year"],
    ...payslipRows(result).map((row) => [row.label, plain(row.values.week), plain(row.values.fortnight), plain(row.values.month), plain(row.values.year)]),
    [],
    ["At tax time (AUD)", "Year"],
    ...taxTimeRows(result).map((row) => [row.label, plain(row.cents)]),
    [result.taxTime.refund >= 0 ? "Estimated refund" : "Estimated bill", plain(Math.abs(result.taxTime.refund))],
    [],
    ["Super (AUD)", "Year"],
    ["Employer", plain(result.super.employer)], ["Before-tax extra", plain(result.super.sacrificed)],
    ["After-tax extra", plain(result.super.afterTax)], ["Contributions tax", plain(-result.super.contributionsTax)],
    ["Government top-ups", plain(result.super.coContribution + result.super.lowIncomeOffset)], ["Into your fund", plain(result.super.intoFund)],
  ]);
}
