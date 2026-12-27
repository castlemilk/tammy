/** What the visitor types, turned into sums and back into a link. Nothing here leaves the browser. */
import { aud } from "../calculations";
import { calculatePay, perYear, type EmployerType, type Overtime, type PayCycle, type PayInput, type PayResult, type Payslip } from "./calculate";
import { DEFAULT_PAY_YEAR, PAY_YEARS, type PayYear } from "./rates";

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

/** "$90,000", "90k" and "90 000.50" are all fine. Empty is nothing; anything else is a mistake. */
export function readMoney(text: string): number | null {
  const cleaned = text.trim().replace(/[$,\s]/g, "").toLowerCase();
  if (cleaned === "") return 0;
  const match = /^(\d{1,8}(?:\.\d{1,2})?|\.\d{1,2})(k?)$/.exec(cleaned);
  if (!match) return null;
  const cents = Math.round(Number(match[1]) * (match[2] ? 100_000 : 100));
  return cents <= 1_000_000_000 ? cents : null;
}
function readNumber(text: string, most: number, whole = false): number | null {
  const cleaned = text.trim().replace(/%$/, "").trim();
  if (cleaned === "") return 0;
  if (!(whole ? /^\d{1,3}$/ : /^\d{1,4}(?:\.\d{1,3})?$/).test(cleaned)) return null;
  const value = Number(cleaned);
  return value <= most ? value : null;
}

export type FormErrors = Partial<Record<TextKey | `overtime-${number}`, string>>;
const MONEY_ERROR = "Use dollars and cents, like 1,250.00.";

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
  const params = new URLSearchParams();
  for (const key of Object.keys(DEFAULT_FORM) as (keyof PayForm)[]) {
    if (key === "overtime" || form[key] === DEFAULT_FORM[key]) continue;
    const value = form[key];
    params.set(key, typeof value === "boolean" ? (value ? "1" : "0") : String(value));
  }
  if (form.overtime.length > 0)
    params.set("overtime", form.overtime.map((row) => [row.hours, row.per, row.kind, row.rate, row.weeks, row.paysSuper ? "1" : "0"].join("~")).join("!"));
  return params.toString();
}
/** Read a link back, ignoring anything it doesn't recognise. */
export function formFromLink(fragment: string): PayForm {
  const params = new URLSearchParams(fragment.replace(/^#/, ""));
  const form: Record<string, unknown> = { ...DEFAULT_FORM };
  for (const [key, value] of params) {
    if (Object.hasOwn(CHOICES, key)) {
      if ((CHOICES[key as ChoiceKey] as readonly string[]).includes(value)) form[key] = value;
    } else if (Object.hasOwn(SWITCHES, key)) form[key] = value === "1";
    else if (Object.hasOwn(TEXT, key)) form[key] = value.slice(0, 20);
  }
  form["overtime"] = (params.get("overtime") ?? "").split("!").filter(Boolean).slice(0, MAX_OVERTIME).map((text): OvertimeRow => {
    const [hours = "", per = "", kind = "", rate = "", weeks = "", paysSuper = ""] = text.split("~");
    return {
      hours: hours.slice(0, 8), rate: rate.slice(0, 12), weeks: weeks.slice(0, 5), paysSuper: paysSuper === "1",
      per: (CHOICES.allowancePer as readonly string[]).includes(per) ? (per as Per) : "week",
      kind: ["1", "1.5", "2", "2.5", "rate"].includes(kind) ? (kind as OvertimeRow["kind"]) : "1.5",
    };
  });
  return form as unknown as PayForm;
}

const PER_WORDS = { year: "a year", month: "a month", fortnight: "a fortnight", week: "a week", day: "a day", hour: "an hour" } as const;
/** "$90,000 a year": how a pay is named when two sit side by side. */
export function payName(form: PayForm): string {
  const cents = readMoney(form.amount) ?? 0;
  return `${money(cents)} ${PER_WORDS[form.per]}`;
}
/** Whole dollars without ".00"; cents only when there are some. */
export function money(cents: number): string {
  return aud(cents).replace(/\.00$/, "");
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
  const total = parts.reduce((sum, part) => sum + part.cents, 0);
  if (total <= 0 || parts.some((part) => part.cents < 0)) return [];
  const exact = parts.map((part) => (part.cents / total) * 100);
  const shares = exact.map(Math.floor);
  const order = exact.map((value, index) => [value - Math.floor(value), index] as const).toSorted((a, b) => b[0] - a[0]);
  for (let left = 100 - shares.reduce((sum, share) => sum + share, 0), at = 0; left > 0; left -= 1, at += 1) {
    const index = order[at]![1];
    shares[index] = shares[index]! + 1;
  }
  return parts.flatMap((part, index) => (part.cents > 0 ? [{ ...part, share: shares[index]! }] : []));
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

const csvCell = (value: string) => (/[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
/** Opens in Excel, Numbers or Google Sheets. Amounts are plain numbers so they can be added up. */
export function payToCsv(form: PayForm, result: PayResult): string {
  const plain = (cents: number) => (cents / 100).toFixed(2);
  const lines: string[][] = [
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
  ];
  return lines.map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
