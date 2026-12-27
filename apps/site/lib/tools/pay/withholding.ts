/**
 * PAYG withholding: what an employer takes from one pay, from the ATO's published formulas.
 * This isn't the year's tax. The two differ by rounding, offsets, deductions and other income.
 */
import {
  BONUS_WITHHOLDING_LIMIT, RATES,
  type Coefficient, type LoanWithholding, type PayYear, type WithholdingTable,
} from "./rates";

export type PayCycle = "week" | "fortnight" | "month";
export type TaxStatus = "resident" | "second-job" | "foreign" | "working-holiday" | "no-tfn";
export type MedicareExemption = "none" | "half" | "full";

/** The ATO's x: whole dollars plus 99 cents. */
const formulaEarnings = (cents: number) => Math.floor(cents / 100) + 0.99;

/** Equivalent weekly earnings, by the schedule's own rule for each pay cycle. */
function weeklyEarnings(cents: number, cycle: PayCycle): number {
  if (cycle === "week") return formulaEarnings(cents);
  if (cycle === "fortnight") return formulaEarnings(Math.floor(cents / 2));
  // A monthly amount ending in 33 cents has one cent added before it is converted.
  const adjusted = cents % 100 === 33 ? cents + 1 : cents;
  return formulaEarnings(Math.floor((adjusted * 3) / 13 + 1e-6));
}

/** Weekly withholding, in whole dollars, turned back into the pay cycle. */
function fromWeekly(dollars: number, cycle: PayCycle): number {
  const weekly = Math.round(dollars + 1e-9);
  if (cycle === "week") return weekly;
  return cycle === "fortnight" ? weekly * 2 : Math.round((weekly * 13) / 3);
}

function applyCoefficients(x: number, table: readonly Coefficient[]): number {
  const [, a, b] = table.find(([below]) => Math.floor(x) < below) ?? table[table.length - 1]!;
  return a === 0 ? 0 : Math.max(0, a * x - b);
}

function scale(table: WithholdingTable, status: TaxStatus, exemption: MedicareExemption): readonly Coefficient[] {
  if (status === "foreign") return table.foreign;
  if (status === "second-job") return table.notClaimed;
  if (exemption === "full") return table.fullExemption;
  return exemption === "half" ? table.halfExemption : table.claimed;
}

/** The study loan part, which the schedule works out and rounds on its own. */
export function loanWithheld(cents: number, cycle: PayCycle, claimed: boolean, table: LoanWithholding): number {
  const x = weeklyEarnings(cents, cycle);
  if (table.kind === "marginal") return fromWeekly(applyCoefficients(x, claimed ? table.claimed : table.notClaimed), cycle);
  const percent = (claimed ? table.claimed : table.notClaimed).reduce((found, [from, rate]) => (x >= from ? rate : found), 0);
  return fromWeekly((x * percent) / 100, cycle);
}

export interface Withheld { readonly tax: number; readonly loan: number }

/** Whole dollars withheld from one ordinary pay. Null when the ATO has no table for the year. */
export function withholdFromPay(
  year: PayYear, cents: number, cycle: PayCycle, status: TaxStatus,
  options: { readonly exemption?: MedicareExemption; readonly loan?: boolean } = {},
): Withheld | null {
  const { withholding, loanWithholding } = RATES[year];
  if (!withholding || !loanWithholding) return null;
  if (cents <= 0) return { tax: 0, loan: 0 };
  // Without a tax file number the top rate applies to every whole dollar, and the loan part is included.
  if (status === "no-tfn") return { tax: Math.floor(Math.floor(cents / 100) * 0.47 + 1e-9), loan: 0 };
  const tax = fromWeekly(applyCoefficients(weeklyEarnings(cents, cycle), scale(withholding, status, options.exemption ?? "none")), cycle);
  return { tax, loan: options.loan ? loanWithheld(cents, cycle, status !== "second-job", loanWithholding) : 0 };
}

/** Schedule 5, method A: the bonus is spread over the year's pays, and capped at 47%. */
export function withholdFromBonus(
  year: PayYear, payCents: number, bonusCents: number, cycle: PayCycle, status: TaxStatus,
  options: { readonly exemption?: MedicareExemption; readonly loan?: boolean } = {},
): Withheld | null {
  const pays = { week: 52, fortnight: 26, month: 12 }[cycle];
  const pay = Math.floor(payCents / 100) * 100;
  const without = withholdFromPay(year, pay, cycle, status, options);
  const share = Math.floor(bonusCents / pays / 100) * 100;
  const withShare = withholdFromPay(year, pay + share, cycle, status, options);
  if (!without || !withShare) return null;
  if (bonusCents <= 0) return { tax: 0, loan: 0 };
  const limit = Math.floor((bonusCents / 100) * BONUS_WITHHOLDING_LIMIT);
  const loan = Math.max(0, withShare.loan - without.loan) * pays;
  const total = Math.min(limit, Math.max(0, withShare.tax - without.tax) * pays + loan);
  return { tax: total - Math.min(loan, total), loan: Math.min(loan, total) };
}
