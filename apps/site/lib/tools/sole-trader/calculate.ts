/**
 * What a sole trader should set aside. Money goes in and comes out as whole cents, for one income year.
 *
 * A sole trader has one tax return, so business profit is taxed on top of any wage. The set-aside is the GST
 * owed on sales, plus whatever the year's tax comes to beyond what an employer or client already took out.
 */
import { gstBreakdown } from "../calculations";
import {
  bracketTax, calculatePay, DEFAULT_INPUT, lowIncomeOffset, medicareLevy, seniorsOffset, studyLoanRepayment, surchargeRate,
} from "../pay/calculate";
import { DIVISION_293_INCOME, RATES, SMALL_BUSINESS_OFFSET } from "../pay/rates";
import {
  CAR_KILOMETRES, GST_THRESHOLD, INSTALMENT_ENTRY, LOSS_RULES, SET_RATES, SMALL_BUSINESS_TURNOVER, type SoleTraderYear,
} from "./rates";

export interface SoleTraderInput {
  readonly year: SoleTraderYear;
  readonly salesCents: number; readonly costsCents: number;
  readonly gstRegistered: boolean;
  /** Whether the two amounts above were typed with GST in them. */
  readonly amountsIncludeGst: boolean;
  /** The parts of sales and costs that carry no GST. */
  readonly salesWithoutGstCents: number; readonly costsWithoutGstCents: number;
  readonly kilometres: number; readonly homeHours: number;
  readonly pastLossesCents: number; readonly passesLossTest: boolean;
  /** The personal services income rules apply, which rules out the small business offset. */
  readonly personalServices: boolean;
  readonly wageCents: number;
  /** Null estimates it from the ATO's pay tables. */
  readonly wageWithheldCents: number | null;
  readonly workExpensesCents: number;
  readonly otherIncomeCents: number; readonly otherDeductionsCents: number;
  readonly superCents: number; readonly studyLoan: boolean;
  /** Tax clients or a labour hire firm already took out of business payments. */
  readonly takenByClientsCents: number;
  readonly hospitalCover: boolean; readonly senior: boolean;
  readonly partner: boolean; readonly partnerIncomeCents: number; readonly children: number;
}

export const DEFAULT_SOLE_TRADER: SoleTraderInput = {
  year: "2026-27", salesCents: 9_900_000, costsCents: 1_650_000, gstRegistered: true, amountsIncludeGst: true,
  salesWithoutGstCents: 0, costsWithoutGstCents: 0, kilometres: 0, homeHours: 0, pastLossesCents: 0, passesLossTest: false, personalServices: false,
  wageCents: 0, wageWithheldCents: null, workExpensesCents: 0, otherIncomeCents: 0, otherDeductionsCents: 0,
  superCents: 0, studyLoan: false, takenByClientsCents: 0,
  hospitalCover: true, senior: false, partner: false, partnerIncomeCents: 0, children: 0,
};

const round = Math.round;
const positive = (value: number) => Math.max(0, value);
const wholeDollars = (cents: number) => Math.floor(positive(cents) / 100);

/** Split an amount into what's before GST, the GST, and what changes hands. */
function splitGst(cents: number, withoutGst: number, input: SoleTraderInput) {
  if (!input.gstRegistered) return { before: cents, gst: 0, paid: cents };
  const plain = Math.min(withoutGst, cents);
  const split = gstBreakdown(cents - plain, input.amountsIncludeGst ? "remove" : "add");
  return { before: split.exclusiveCents + plain, gst: split.gstCents, paid: split.inclusiveCents + plain };
}

export interface SoleTraderResult {
  readonly input: SoleTraderInput;
  /** Everything customers pay, GST included. */
  readonly received: number;
  readonly sales: number; readonly costs: number; readonly costsPaid: number;
  readonly gst: { readonly onSales: number; readonly onCosts: number; readonly net: number; readonly mustRegister: boolean; readonly toThreshold: number };
  readonly carClaim: number; readonly homeClaim: number;
  readonly profit: number;
  readonly loss: { readonly made: number; readonly used: number; readonly carried: number; readonly pastUsed: number };
  readonly tax: {
    readonly deductions: number; readonly superDeducted: number; readonly superOverCap: number; readonly superCap: number;
    readonly taxable: number; readonly bracketTax: number;
    readonly offsets: readonly { readonly label: string; readonly cents: number }[]; readonly offsetsUsed: number;
    readonly incomeTax: number; readonly medicare: number; readonly surcharge: number; readonly surchargeWithoutCover: number;
    readonly loan: number; readonly total: number; readonly wageWithheld: number;
    /** What's left to pay after tax already taken out. Below zero is a refund. */
    readonly bill: number;
    readonly division293: number;
  };
  /** GST and tax together, never below zero. */
  readonly setAside: number;
  /** Share of every payment to put away, rounded up to a whole percent. */
  readonly percent: number;
  /** What the business leaves after its costs, GST and tax. */
  readonly kept: number;
  /** Next year's instalments, if this return brings them on. Zero when it wouldn't. */
  readonly nextInstalment: number;
}

export function calculateSoleTrader(input: SoleTraderInput): SoleTraderResult {
  const year = RATES[input.year];

  /* ---- The business ---- */
  const sold = splitGst(input.salesCents, input.salesWithoutGstCents, input);
  const spent = splitGst(input.costsCents, input.costsWithoutGstCents, input);
  const gstNet = sold.gst - spent.gst;
  const rates = SET_RATES[input.year];
  const carClaim = round(Math.min(input.kilometres, CAR_KILOMETRES) * rates.kilometre * 100);
  const homeClaim = round(input.homeHours * rates.homeHour * 100);
  const profit = sold.before - spent.before - carClaim - homeClaim;
  const pastUsed = Math.min(input.pastLossesCents, positive(profit));
  const business = positive(profit) - pastUsed;

  /* ---- Everything else on the return ---- */
  const workDeduction = Math.max(Math.min(year.standardDeduction * 100, input.wageCents), input.workExpensesCents);
  const deductions = workDeduction + input.otherDeductionsCents;
  const employerSuper = round(Math.min(input.wageCents, year.super.maximumBase * 100) * year.super.guarantee);
  const superCap = year.super.concessionalCap * 100;
  const beforeSuper = positive(input.wageCents + input.otherIncomeCents + business - deductions);
  // A super deduction can take income to nil, but it can't make a loss.
  const superDeducted = Math.min(input.superCents, beforeSuper);
  const superOverCap = positive(employerSuper + superDeducted - superCap);

  /* ---- A business loss ---- */
  const made = positive(-profit);
  const lossIncome = (beforeSuper + superOverCap) / 100;
  const lossCounts = lossIncome < LOSS_RULES.incomeBelow && (sold.before >= LOSS_RULES.salesFrom * 100 || input.passesLossTest);
  const beforeLoss = beforeSuper - superDeducted + superOverCap;
  const lossUsed = lossCounts ? Math.min(made, beforeLoss) : 0;
  const taxable = wholeDollars(beforeLoss - lossUsed);

  /* ---- Income tax ---- */
  const taxOnBrackets = bracketTax(taxable, year.resident);
  const superDollars = superDeducted / 100;
  const offsets: { label: string; cents: number }[] = [];
  const addOffset = (label: string, cents: number) => { if (cents > 0) offsets.push({ label, cents: round(cents) }); };
  if (business > 0 && taxable > 0 && !input.personalServices && sold.before < SMALL_BUSINESS_TURNOVER * 100)
    addOffset("Small business income tax offset", Math.min(
      SMALL_BUSINESS_OFFSET.maximum * 100, taxOnBrackets * Math.min(1, business / 100 / taxable) * SMALL_BUSINESS_OFFSET.rate));
  addOffset("Low income tax offset", lowIncomeOffset(taxable));
  if (input.senior) addOffset("Seniors and pensioners tax offset", seniorsOffset(input.year, taxable + superDollars, input.partner));
  if (year.workersOffset)
    addOffset("Working Australians tax offset", Math.min(year.workersOffset * 100, bracketTax(wholeDollars(input.wageCents + business - lossUsed - workDeduction), year.resident)));
  addOffset("Offset for super over the cap", superOverCap * 0.15);
  const offsetsUsed = Math.min(taxOnBrackets, offsets.reduce((sum, offset) => sum + offset.cents, 0));
  const incomeTax = taxOnBrackets - offsetsUsed;

  /* ---- Medicare and a study loan ---- */
  const family = input.partner || input.children > 0;
  const partnerIncome = input.partner ? wholeDollars(input.partnerIncomeCents) : 0;
  const levy = medicareLevy({
    year: input.year, taxable, senior: input.senior, exemption: "none", partner: input.partner, partnerIncome, children: input.children,
  });
  // A low earner in a family doesn't pay the surcharge, whatever the family earns.
  const surchargeWithoutCover = family && taxable <= year.medicare.single ? 0
    : round(taxable * surchargeRate(input.year, taxable + superDollars + partnerIncome, family, input.children) * 100);
  const surcharge = input.hospitalCover ? 0 : surchargeWithoutCover;
  const loanExcused = family && (levy.reducedForFamily || levy.levy === 0);
  const loan = input.studyLoan && !loanExcused ? studyLoanRepayment(input.year, Math.floor(taxable + superDollars)) : 0;
  const total = incomeTax + levy.levy + surcharge + loan;

  /* ---- What's still to find ---- */
  const wageWithheld = input.wageCents === 0 ? 0 : input.wageWithheldCents
    ?? calculatePay({ ...DEFAULT_INPUT, year: input.year, amountCents: input.wageCents, studyLoan: input.studyLoan }).taxTime.withheld;
  const bill = total - wageWithheld - input.takenByClientsCents;
  const setAside = positive(gstNet + positive(bill));
  const percent = sold.paid > 0 ? Math.min(100, positive(Math.ceil((setAside / sold.paid) * 100 - 1e-9))) : 0;
  const lowTaxSuper = (employerSuper + superDeducted - superOverCap) / 100;
  const division293 = round(Math.min(positive(taxable + lowTaxSuper - DIVISION_293_INCOME), lowTaxSuper) * 15);
  // Instalments leave out the surcharge.
  const notional = bill - surcharge;
  const instalmentIncome = sold.before + input.otherIncomeCents;
  const joins = instalmentIncome >= INSTALMENT_ENTRY.instalmentIncome * 100 && bill >= INSTALMENT_ENTRY.taxPayable * 100
    && notional >= INSTALMENT_ENTRY.notionalTax * 100;

  return {
    input, received: sold.paid, sales: sold.before, costs: spent.before, costsPaid: spent.paid,
    gst: {
      onSales: sold.gst, onCosts: spent.gst, net: gstNet,
      mustRegister: sold.before >= GST_THRESHOLD * 100, toThreshold: positive(GST_THRESHOLD * 100 - sold.before),
    },
    carClaim, homeClaim, profit,
    loss: { made, used: lossUsed, carried: made - lossUsed + (input.pastLossesCents - pastUsed), pastUsed },
    tax: {
      deductions, superDeducted, superOverCap, superCap, taxable: taxable * 100, bracketTax: taxOnBrackets, offsets, offsetsUsed, incomeTax,
      medicare: levy.levy, surcharge, surchargeWithoutCover, loan, total, wageWithheld, bill, division293,
    },
    setAside, percent, kept: sold.paid - spent.paid - gstNet - positive(bill),
    nextInstalment: joins ? round(notional / 4) : 0,
  };
}
