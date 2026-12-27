/**
 * The pay calculator's sums. Money goes in and comes out as whole cents.
 *
 * Two answers, kept apart on purpose:
 *   payslip:  what an employer withholds from each pay (withholding.ts).
 *   taxTime:  the year's tax once offsets, deductions and other income count.
 */
import {
  CO_CONTRIBUTION, DIVISION_293_INCOME, FAMILY_TAX_BENEFIT, FRINGE, LITO, RATES, SENIORS_OFFSET,
  SMALL_BUSINESS_OFFSET, SPOUSE_OFFSET, type Bracket, type PayYear,
} from "./rates";
import { familyTaxBenefit, type FamilyBenefit } from "./family";
import {
  withholdFromBonus, withholdFromPay, type MedicareExemption, type PayCycle, type TaxStatus,
} from "./withholding";

export type { MedicareExemption, PayCycle, TaxStatus } from "./withholding";
export type AmountPer = "year" | "month" | "fortnight" | "week" | "day" | "hour";
export type EmployerType = keyof typeof FRINGE.caps;

export interface Overtime {
  readonly hours: number; readonly per: "week" | "fortnight" | "month" | "year";
  /** Times the ordinary hourly rate, or null when `rateCents` is given. */
  readonly multiple: number | null; readonly rateCents: number;
  readonly weeks: number | null; readonly paysSuper: boolean;
}

export interface PayInput {
  readonly year: PayYear;
  readonly amountCents: number; readonly per: AmountPer; readonly cycle: PayCycle;
  readonly weeksInYear: number;
  readonly hoursPerWeek: number; readonly daysPerWeek: number; readonly fullTimeHours: number;
  readonly unpaidWeeks: number; readonly purchasedLeaveWeeks: number; readonly partTime: boolean;
  readonly includesSuper: boolean; readonly status: TaxStatus; readonly studyLoan: boolean;
  /** Second job only: this year's pay from the main job. */
  readonly mainJobCents: number;
  readonly overtime: readonly Overtime[];
  readonly bonusCents: number; readonly bonusRegular: boolean; readonly bonusToSuper: boolean; readonly bonusIncludesSuper: boolean;
  readonly allowanceTaxableCents: number; readonly allowanceTaxFreeCents: number; readonly allowancePaysSuper: boolean;
  /** Null uses the super guarantee rate for the year. */
  readonly superRate: number | null; readonly superStopsAtMaximum: boolean;
  readonly superSacrificeCents: number; readonly superSacrificePercent: number;
  readonly superAfterTaxCents: number; readonly superForSpouseCents: number; readonly unusedCapCents: number;
  readonly carCostCents: number; readonly carValueCents: number; readonly carElectric: boolean;
  readonly packagedCents: number; readonly employer: EmployerType; readonly otherSacrificeCents: number;
  /** Reportable fringe benefits already on an income statement. */
  readonly reportableCents: number;
  readonly workExpensesCents: number; readonly otherDeductionsCents: number;
  readonly investmentIncomeCents: number; readonly frankingCents: number;
  readonly rentCents: number; readonly rentCostsCents: number; readonly capitalGainCents: number;
  readonly businessIncomeCents: number; readonly businessCostsCents: number; readonly smallBusiness: boolean;
  readonly otherOffsetsCents: number;
  readonly hospitalCover: boolean; readonly medicare: MedicareExemption; readonly senior: boolean;
  readonly partner: boolean; readonly partnerIncomeCents: number;
  readonly under5: number; readonly from5: number; readonly from13: number;
  readonly familyBenefit: boolean; readonly care: number;
  readonly childSupportReceivedCents: number; readonly childSupportPaidCents: number;
}

export const DEFAULT_INPUT: PayInput = {
  year: "2026-27", amountCents: 9_000_000, per: "year", cycle: "fortnight", weeksInYear: 52,
  hoursPerWeek: 38, daysPerWeek: 5, fullTimeHours: 38, unpaidWeeks: 0, purchasedLeaveWeeks: 0, partTime: false,
  includesSuper: false, status: "resident", studyLoan: false, mainJobCents: 0, overtime: [],
  bonusCents: 0, bonusRegular: false, bonusToSuper: false, bonusIncludesSuper: false,
  allowanceTaxableCents: 0, allowanceTaxFreeCents: 0, allowancePaysSuper: false,
  superRate: null, superStopsAtMaximum: true, superSacrificeCents: 0, superSacrificePercent: 0,
  superAfterTaxCents: 0, superForSpouseCents: 0, unusedCapCents: 0,
  carCostCents: 0, carValueCents: 0, carElectric: false, packagedCents: 0, employer: "none", otherSacrificeCents: 0, reportableCents: 0,
  workExpensesCents: 0, otherDeductionsCents: 0, investmentIncomeCents: 0, frankingCents: 0,
  rentCents: 0, rentCostsCents: 0, capitalGainCents: 0, businessIncomeCents: 0, businessCostsCents: 0, smallBusiness: true,
  otherOffsetsCents: 0, hospitalCover: true, medicare: "none", senior: false, partner: false, partnerIncomeCents: 0,
  under5: 0, from5: 0, from13: 0, familyBenefit: false, care: 100, childSupportReceivedCents: 0, childSupportPaidCents: 0,
};

const round = Math.round;
const positive = (value: number) => Math.max(0, value);

/** Tax on whole dollars of taxable income, in cents. */
export function bracketTax(taxableDollars: number, brackets: readonly Bracket[]): number {
  return round(brackets.reduce((tax, [over, rate], index) => {
    const upTo = brackets[index + 1]?.[0] ?? Number.POSITIVE_INFINITY;
    return tax + positive(Math.min(taxableDollars, upTo) - over) * rate * 100;
  }, 0));
}

export function lowIncomeOffset(taxable: number): number {
  if (taxable <= LITO.firstFrom) return LITO.maximum * 100;
  if (taxable <= LITO.secondFrom) return round((LITO.maximum - (taxable - LITO.firstFrom) * LITO.firstTaper) * 100);
  return round(positive(LITO.secondAmount - (taxable - LITO.secondFrom) * LITO.secondTaper) * 100);
}

/** The low and middle income tax offset as it stood in 2021–22, its last year. */
export function middleIncomeOffset(taxable: number): number {
  if (taxable <= 37_000) return 67_500;
  if (taxable <= 48_000) return round(Math.min(1_500, 675 + (taxable - 37_000) * 0.075) * 100);
  return round(positive(1_500 - positive(taxable - 90_000) * 0.03) * 100);
}

/** Seniors offset. The income where it starts to reduce follows the ATO's own formula for the year's lowest rate. */
export function seniorsOffsetFrom(year: PayYear, couple: boolean): number {
  const maximum = couple ? SENIORS_OFFSET.couple : SENIORS_OFFSET.single;
  return Math.ceil(18_200 + (maximum + 445) / RATES[year].resident[0]![1] - 1e-9);
}
export function seniorsOffset(year: PayYear, income: number, couple: boolean): number {
  const maximum = couple ? SENIORS_OFFSET.couple : SENIORS_OFFSET.single;
  return round(positive(maximum - positive(income - seniorsOffsetFrom(year, couple)) * SENIORS_OFFSET.taper) * 100);
}

export interface MedicareInput {
  readonly year: PayYear; readonly taxable: number; readonly senior: boolean; readonly exemption: MedicareExemption;
  readonly partner: boolean; readonly partnerIncome: number; readonly children: number;
}
/** Medicare levy in cents, with the low-income and low-family-income reductions. */
export function medicareLevy(input: MedicareInput): { readonly levy: number; readonly reducedForFamily: boolean } {
  if (input.exemption === "full") return { levy: 0, reducedForFamily: false };
  const thresholds = RATES[input.year].medicare;
  const single = input.senior ? thresholds.seniorSingle : thresholds.single;
  const own = (income: number, from: number) => Math.min(income * 0.02, positive(income - from) * 0.10);
  let levy = own(input.taxable, single);
  let reducedForFamily = false;
  if (levy > 0 && (input.partner || input.children > 0)) {
    const family = (input.senior ? thresholds.seniorFamily : thresholds.family) + thresholds.perChild * input.children;
    const partnerIncome = input.partner ? input.partnerIncome : 0;
    const reduction = positive(family * 0.02 - positive(input.taxable + partnerIncome - family) * 0.08);
    // The partner takes a share only when they'd pay the levy themselves.
    const partnerPays = partnerIncome > thresholds.single;
    const share = partnerPays ? input.taxable / (input.taxable + partnerIncome) : 1;
    const reduced = positive(levy - reduction * share);
    reducedForFamily = reduced < levy;
    levy = reduced;
  }
  return { levy: round(levy * (input.exemption === "half" ? 0.5 : 1) * 100), reducedForFamily };
}

/** Medicare levy surcharge rate for people without hospital cover. */
export function surchargeRate(year: PayYear, income: number, family: boolean, children: number): number {
  const extra = family ? positive(children - 1) * 1_500 : 0;
  const [first, second, third] = RATES[year].surcharge.map((tier) => (family ? tier * 2 + extra : tier)) as [number, number, number];
  if (income > third) return 0.015;
  if (income > second) return 0.0125;
  return income > first ? 0.01 : 0;
}

/** Study loan repayment for the year, in cents, on whole dollars of repayment income. */
export function studyLoanRepayment(year: PayYear, income: number): number {
  const loan = RATES[year].loan;
  if (loan.kind === "flat") {
    const percent = loan.bands.reduce((found, [from, rate]) => (income >= from ? rate : found), 0);
    return round(income * percent);
  }
  if (income >= loan.wholeIncomeFrom) return round(income * loan.wholeIncomeRate * 100);
  return bracketTax(income, loan.bands);
}

/** Ordinary weekly pay times weeks, for each way of writing a pay rate. */
function yearlyBase(input: PayInput): number {
  const worked = positive(input.weeksInYear - input.unpaidWeeks);
  switch (input.per) {
    case "hour": return input.amountCents * input.hoursPerWeek * worked;
    case "day": return input.amountCents * input.daysPerWeek * worked;
    case "week": return input.amountCents * input.weeksInYear;
    case "fortnight": return (input.amountCents * input.weeksInYear) / 2;
    case "month": return input.amountCents * 12;
    case "year": return input.amountCents;
  }
}

/** Turn an amount paid each period into a yearly one. */
export function perYear(cents: number, per: "year" | "month" | "fortnight" | "week", weeksInYear = 52): number {
  return round(per === "year" ? cents : per === "month" ? cents * 12 : per === "fortnight" ? (cents * weeksInYear) / 2 : cents * weeksInYear);
}

export interface Payslip {
  /** Ordinary pays in a year. Fewer when hourly work has weeks off. */
  readonly pays: number;
  /** One pay, in cents. */
  readonly gross: number; readonly beforeTax: number; readonly taxable: number; readonly tax: number; readonly loan: number;
  readonly afterTax: number; readonly taxFree: number; readonly net: number; readonly super: number;
  readonly bonus: { readonly gross: number; readonly tax: number; readonly loan: number; readonly net: number } | null;
}

export interface PayResult {
  readonly input: PayInput;
  readonly grossPay: number; readonly basePay: number; readonly overtimePay: number; readonly bonusPay: number;
  readonly hourlyRate: number;
  /** True when each pay is the year's tax spread evenly, because no withholding table fits. */
  readonly averaged: boolean;
  readonly payslips: Record<PayCycle, Payslip>;
  readonly taxTime: {
    readonly otherIncome: number; readonly income: number; readonly deductions: number; readonly standardDeduction: boolean;
    readonly taxable: number; readonly bracketTax: number;
    readonly offsets: readonly { readonly label: string; readonly cents: number }[]; readonly offsetsUsed: number;
    readonly incomeTax: number; readonly medicare: number; readonly surcharge: number; readonly surchargeWithoutCover: number;
    readonly loan: number; readonly franking: number; readonly total: number;
    readonly withheld: number; readonly refund: number; readonly takeHome: number;
  };
  readonly super: {
    readonly rate: number; readonly employer: number; readonly sacrificed: number; readonly contributionsTax: number;
    readonly afterTax: number; readonly coContribution: number; readonly lowIncomeOffset: number;
    readonly intoFund: number; readonly cap: number; readonly capLeft: number; readonly overCap: number;
    readonly division293: number; readonly afterTaxCap: number;
  };
  readonly packaging: {
    readonly carBeforeTax: number; readonly carAfterTax: number; readonly carExempt: boolean;
    readonly reportable: number; readonly overLimit: number; readonly limit: number;
  };
  readonly family: FamilyBenefit | null;
  readonly package: number;
}

/** A year's tax on this pay alone, in cents, for spreading evenly over its pays. */
function averageWithholding(input: PayInput, payDollars: number): { tax: number; loan: number } {
  const year = RATES[input.year];
  const loan = input.studyLoan ? studyLoanRepayment(input.year, payDollars) : 0;
  if (input.status === "no-tfn") return { tax: round(payDollars * 47), loan: 0 };
  if (input.status === "foreign") return { tax: bracketTax(payDollars, year.foreign), loan };
  if (input.status === "working-holiday") return { tax: bracketTax(payDollars, year.workingHoliday), loan };
  const residentTax = (taxable: number) => positive(bracketTax(taxable, year.resident) - lowIncomeOffset(taxable))
    + medicareLevy({ year: input.year, taxable, senior: false, exemption: input.medicare, partner: false, partnerIncome: 0, children: 0 }).levy;
  if (input.status === "second-job") {
    // The threshold is used up in the main job, so this pay is taxed on top of it.
    const main = Math.max(18_200, Math.floor(input.mainJobCents / 100));
    return {
      tax: positive(residentTax(main + payDollars) - residentTax(main)),
      loan: input.studyLoan ? studyLoanRepayment(input.year, main + payDollars) - studyLoanRepayment(input.year, main) : 0,
    };
  }
  return { tax: residentTax(payDollars), loan };
}

const CYCLES: readonly PayCycle[] = ["week", "fortnight", "month"];

export function calculatePay(input: PayInput): PayResult {
  const year = RATES[input.year];
  const weeks = input.weeksInYear;
  const foreign = input.status === "foreign";
  const holiday = input.status === "working-holiday";
  const resident = !foreign && !holiday;

  /* ---- What the employer pays ---- */
  const leave = positive(52 - input.purchasedLeaveWeeks) / 52;
  const hoursShare = input.partTime && input.per === "year" && input.fullTimeHours > 0 ? input.hoursPerWeek / input.fullTimeHours : 1;
  const quoted = yearlyBase(input) * leave * hoursShare;
  const superRate = input.superRate ?? year.super.guarantee;
  const superLimit = input.superStopsAtMaximum ? year.super.maximumBase * 100 : Number.POSITIVE_INFINITY;
  /** Take super back out of an amount that includes it, given how much of the limit is already used. */
  const withoutSuper = (cents: number, used: number) => {
    const room = positive(superLimit - used);
    const base = cents / (1 + superRate);
    return base <= room ? base : cents - room * superRate;
  };
  const basePay = round(input.includesSuper ? withoutSuper(quoted, 0) : quoted);
  const workedWeeks = input.per === "hour" || input.per === "day" ? positive(weeks - input.unpaidWeeks) : weeks;
  const hourlyRate = input.per === "hour" ? input.amountCents
    : workedWeeks * input.hoursPerWeek > 0 ? basePay / (workedWeeks * input.hoursPerWeek) : 0;

  let overtimePay = 0, overtimeWithSuper = 0;
  for (const line of input.overtime) {
    const lineWeeks = line.weeks ?? workedWeeks;
    const times = line.per === "week" ? lineWeeks : line.per === "fortnight" ? lineWeeks / 2 : line.per === "month" ? (lineWeeks * 12) / weeks : 1;
    const pay = line.hours * times * (line.multiple === null ? line.rateCents : hourlyRate * line.multiple);
    overtimePay += pay;
    if (line.paysSuper) overtimeWithSuper += pay;
  }
  overtimePay = round(overtimePay);
  const bonusPay = round(input.bonusIncludesSuper ? withoutSuper(input.bonusCents, basePay) : input.bonusCents);
  const ordinaryEarnings = basePay + bonusPay + overtimeWithSuper + (input.allowancePaysSuper ? input.allowanceTaxableCents + input.allowanceTaxFreeCents : 0);
  const employerSuper = round(Math.min(ordinaryEarnings, superLimit) * superRate);
  /** Super on ordinary pays. A one-off bonus has its own. */
  const regularSuper = ordinaryEarnings > 0 && !input.bonusRegular ? round((employerSuper * (ordinaryEarnings - bonusPay)) / ordinaryEarnings) : employerSuper;
  const grossPay = basePay + overtimePay + bonusPay + input.allowanceTaxableCents + input.allowanceTaxFreeCents;

  /* ---- What comes out before tax ---- */
  const bonusToSuper = input.bonusToSuper ? bonusPay : 0;
  const lumpBonus = input.bonusRegular ? 0 : bonusPay - bonusToSuper;
  const regularTaxable = grossPay - input.allowanceTaxFreeCents - (input.bonusRegular ? bonusToSuper : bonusPay);
  const wantedSuper = input.superSacrificeCents + round((basePay * input.superSacrificePercent) / 100);
  const carExempt = input.carElectric && input.carValueCents > 0 && year.fuelEfficientCarThreshold > 0
    && input.carValueCents <= year.fuelEfficientCarThreshold * 100;
  const carTaxableValue = input.carCostCents > 0 ? round(input.carValueCents * FRINGE.carRate) : 0;
  // Paying the car's taxable value from after-tax pay leaves no fringe benefits tax to pass on.
  const carAfterTax = carExempt ? 0 : Math.min(input.carCostCents, carTaxableValue);
  const carBeforeTax = input.carCostCents - carAfterTax;
  const before = { left: positive(regularTaxable) };
  const take = (wanted: number) => { const taken = Math.min(before.left, positive(wanted)); before.left -= taken; return taken; };
  const superFromPay = take(wantedSuper);
  const carFromPay = take(carBeforeTax), packagedFromPay = take(input.employer === "none" ? 0 : input.packagedCents), otherFromPay = take(input.otherSacrificeCents);
  const sacrificedSuper = superFromPay + bonusToSuper;
  const regularBeforeTax = superFromPay + carFromPay + packagedFromPay + otherFromPay;
  const taxablePay = before.left;

  /* ---- Fringe benefits on the income statement ---- */
  // The cap is set on the grossed-up value, so the pay it covers is quoted to the next whole dollar.
  const packagedLimit = Math.ceil(FRINGE.caps[input.employer] / FRINGE.grossUp) * 100;
  const reportableOf = (value: number) => (value > FRINGE.reportableOver * 100 ? round(value * FRINGE.grossUp) : 0);
  const reportable = input.reportableCents + reportableOf(packagedFromPay + (carExempt && carFromPay > 0 ? carTaxableValue : 0));
  // Income tests for family payments and offsets count a hospital or charity worker's benefits before the gross-up.
  const adjustedBenefits = input.employer === "none" ? reportable : round(reportable * (1 - FRINGE.fbtRate));

  /* ---- Super ---- */
  const cap = year.super.concessionalCap * 100 + input.unusedCapCents;
  const concessional = employerSuper + sacrificedSuper;
  const overCap = positive(concessional - cap);

  /* ---- The year's tax ---- */
  const mainJob = input.status === "second-job" ? input.mainJobCents : 0;
  const salary = taxablePay + lumpBonus + mainJob;
  const rent = input.rentCents - input.rentCostsCents;
  const business = positive(input.businessIncomeCents - input.businessCostsCents);
  const otherIncome = input.investmentIncomeCents + input.frankingCents + rent + input.capitalGainCents + business;
  const standard = resident ? Math.min(year.standardDeduction * 100, salary) : 0;
  const workDeduction = Math.max(standard, input.workExpensesCents);
  const deductions = workDeduction + input.otherDeductionsCents;
  const income = salary + otherIncome + overCap;
  const taxable = Math.floor(positive(income - deductions) / 100);
  const brackets = foreign ? year.foreign : holiday ? year.workingHoliday : year.resident;
  const taxOnBrackets = bracketTax(taxable, brackets);

  const rentalLoss = positive(-rent) / 100;
  const dollars = (cents: number) => cents / 100;
  const adjustedIncome = taxable + dollars(adjustedBenefits) + dollars(sacrificedSuper) + rentalLoss;
  const children = input.under5 + input.from5 + input.from13;
  const offsets: { label: string; cents: number }[] = [];
  const addOffset = (label: string, cents: number) => { if (cents > 0) offsets.push({ label, cents: round(cents) }); };
  if (resident) {
    addOffset("Low income tax offset", lowIncomeOffset(taxable));
    if (year.lmito) addOffset("Low and middle income tax offset", taxable <= 126_000 ? middleIncomeOffset(taxable) : 0);
    if (input.senior) addOffset("Seniors and pensioners tax offset", seniorsOffset(input.year, adjustedIncome, input.partner));
    if (year.workersOffset) {
      const labour = Math.floor(positive(salary + business - workDeduction) / 100);
      addOffset("Working Australians tax offset", Math.min(year.workersOffset * 100, bracketTax(labour, brackets)));
    }
  }
  if (input.smallBusiness && business > 0 && taxable > 0)
    addOffset("Small business income tax offset", Math.min(SMALL_BUSINESS_OFFSET.maximum * 100, taxOnBrackets * Math.min(1, dollars(business) / taxable) * SMALL_BUSINESS_OFFSET.rate));
  if (input.partner && input.superForSpouseCents > 0) {
    const partnerIncome = dollars(input.partnerIncomeCents);
    const counted = positive(SPOUSE_OFFSET.contribution - positive(partnerIncome - SPOUSE_OFFSET.incomeFrom));
    if (partnerIncome < SPOUSE_OFFSET.incomeTo) addOffset("Spouse super offset", Math.min(counted * 100, input.superForSpouseCents) * SPOUSE_OFFSET.rate);
  }
  addOffset("Offset for super over the cap", overCap * 0.15);
  addOffset("Other offsets", input.otherOffsetsCents);
  const offsetsUsed = Math.min(taxOnBrackets, offsets.reduce((sum, offset) => sum + offset.cents, 0));
  const incomeTax = taxOnBrackets - offsetsUsed;

  const family = input.partner || children > 0;
  const partnerIncome = input.partner ? Math.floor(dollars(input.partnerIncomeCents)) : 0;
  const levy = resident
    ? medicareLevy({ year: input.year, taxable, senior: input.senior, exemption: input.medicare, partner: input.partner, partnerIncome, children })
    : { levy: 0, reducedForFamily: false };
  const surchargeIncome = taxable + dollars(reportable) + dollars(sacrificedSuper) + rentalLoss + partnerIncome;
  const ownSurchargeIncome = taxable + dollars(reportable);
  const lowEarnerInFamily = family && taxable <= year.medicare.single;
  const surchargeWithoutCover = !resident || input.medicare === "full" || lowEarnerInFamily ? 0
    : round(ownSurchargeIncome * surchargeRate(input.year, surchargeIncome, family, children) * 100);
  const surcharge = input.hospitalCover ? 0 : surchargeWithoutCover;

  const repaymentIncome = Math.floor(taxable + dollars(reportable) + dollars(sacrificedSuper) + rentalLoss);
  const loanExcused = family && resident && (levy.reducedForFamily || (levy.levy === 0 && input.medicare === "none"));
  const loan = input.studyLoan && !loanExcused ? studyLoanRepayment(input.year, repaymentIncome) : 0;
  const total = incomeTax + levy.levy + surcharge + loan - input.frankingCents;

  /* ---- Each pay ---- */
  const options = { exemption: input.medicare, loan: input.studyLoan };
  const averaged = year.withholding === null || holiday;
  // With no table to follow, or a rate that climbs through the year, spread the pay's own yearly tax.
  const payOnly = Math.floor((taxablePay + lumpBonus) / 100);
  const averageTax = averaged ? averageWithholding(input, payOnly) : { tax: 0, loan: 0 };
  const payslips = {} as Record<PayCycle, Payslip>;
  const withheldFor = {} as Record<PayCycle, { tax: number; loan: number }>;
  const taxedPay = taxablePay + lumpBonus;
  const afterTaxYear = input.superAfterTaxCents + input.superForSpouseCents + carAfterTax;
  for (const cycle of CYCLES) {
    const pays = ((cycle === "week" ? weeks : cycle === "fortnight" ? weeks / 2 : 12) * workedWeeks) / weeks || 0;
    const each = (yearCents: number) => (pays > 0 ? round(yearCents / pays) : 0);
    const taxableEach = each(taxablePay);
    let tax = 0, loanPart = 0;
    let bonus: Payslip["bonus"] = null;
    let yearTax = 0, yearLoan = 0;
    if (averaged) {
      const regularShare = taxedPay > 0 ? taxablePay / taxedPay : 0;
      tax = each(averageTax.tax * regularShare);
      loanPart = each(averageTax.loan * regularShare);
      yearTax = averageTax.tax; yearLoan = averageTax.loan;
      if (lumpBonus > 0) {
        const bonusTax = round(averageTax.tax * (1 - regularShare)), bonusLoan = round(averageTax.loan * (1 - regularShare));
        bonus = { gross: lumpBonus, tax: bonusTax, loan: bonusLoan, net: lumpBonus - bonusTax - bonusLoan };
      }
    } else {
      const withheld = withholdFromPay(input.year, taxableEach, cycle, input.status, options)!;
      tax = withheld.tax * 100; loanPart = withheld.loan * 100;
      yearTax = round(tax * pays); yearLoan = round(loanPart * pays);
      if (lumpBonus > 0) {
        const extra = withholdFromBonus(input.year, taxableEach, lumpBonus, cycle, input.status, options)!;
        bonus = { gross: lumpBonus, tax: extra.tax * 100, loan: extra.loan * 100, net: lumpBonus - (extra.tax + extra.loan) * 100 };
        yearTax += bonus.tax; yearLoan += bonus.loan;
      }
    }
    const taxFree = each(input.allowanceTaxFreeCents);
    const beforeTax = each(regularBeforeTax), afterTax = each(afterTaxYear);
    payslips[cycle] = {
      pays, gross: taxableEach + beforeTax + taxFree, beforeTax, taxable: taxableEach, tax, loan: loanPart, afterTax, taxFree,
      net: taxableEach + taxFree - tax - loanPart - afterTax, super: each(regularSuper), bonus,
    };
    withheldFor[cycle] = { tax: yearTax, loan: yearLoan };
  }
  // A main job elsewhere has its own withholding, with the tax-free threshold claimed there.
  let mainWithheld = 0;
  if (mainJob > 0) {
    const pays = input.cycle === "month" ? 12 : input.cycle === "fortnight" ? 26 : 52;
    const main = withholdFromPay(input.year, round(mainJob / pays), input.cycle, "resident", options);
    const average = averageWithholding({ ...input, status: "resident" }, Math.floor(mainJob / 100));
    mainWithheld = main ? (main.tax + main.loan) * 100 * pays : average.tax + average.loan;
  }
  const withheld = withheldFor[input.cycle].tax + withheldFor[input.cycle].loan + mainWithheld;

  /* ---- Super, once the year's income is known ---- */
  const div293Income = taxable + dollars(reportable) + rentalLoss + dollars(concessional - overCap);
  const division293 = resident || foreign ? round(Math.min(positive(div293Income - DIVISION_293_INCOME), dollars(concessional - overCap)) * 0.15 * 100) : 0;
  const totalIncome = dollars(positive(income)) + dollars(reportable) + dollars(sacrificedSuper);
  const { coContributionLower: lower, coContributionUpper: upper } = year.super;
  const coMaximum = totalIncome >= upper ? 0 : CO_CONTRIBUTION.maximum * (totalIncome <= lower ? 1 : (upper - totalIncome) / (upper - lower));
  const coContribution = resident && salary > 0 && input.superAfterTaxCents > 0
    ? round(Math.min(coMaximum * 100, input.superAfterTaxCents * CO_CONTRIBUTION.rate)) : 0;
  const lowIncomeSuper = resident && salary > 0 && adjustedIncome <= year.super.listoIncome
    ? Math.min(year.super.listoMaximum * 100, round((concessional - overCap) * 0.15)) : 0;
  const contributionsTax = round(concessional * 0.15);

  /* ---- Family Tax Benefit ---- */
  const familyIncome = taxable + dollars(adjustedBenefits) + dollars(sacrificedSuper) + rentalLoss - dollars(input.childSupportPaidCents);
  const benefit = input.familyBenefit && children > 0 && input.year === FAMILY_TAX_BENEFIT.year && resident
    ? familyTaxBenefit({
      under5: input.under5, from5: input.from5, from13: input.from13, couple: input.partner,
      income: positive(familyIncome), partnerIncome, care: input.care, childSupportReceived: dollars(input.childSupportReceivedCents),
    }) : null;

  const packagedAway = regularBeforeTax + bonusToSuper;
  return {
    input, grossPay, basePay, overtimePay, bonusPay, hourlyRate: round(hourlyRate), averaged, payslips,
    taxTime: {
      otherIncome, income, deductions, standardDeduction: standard > 0 && standard >= input.workExpensesCents,
      taxable: taxable * 100, bracketTax: taxOnBrackets, offsets, offsetsUsed, incomeTax, medicare: levy.levy, surcharge, surchargeWithoutCover,
      loan, franking: input.frankingCents, total, withheld, refund: withheld - total,
      // Everything earned, less what was packaged, tax, and anything paid from after-tax pay.
      takeHome: grossPay + mainJob + otherIncome - input.frankingCents - packagedAway - total - afterTaxYear,
    },
    super: {
      rate: superRate, employer: employerSuper, sacrificed: sacrificedSuper, contributionsTax,
      afterTax: input.superAfterTaxCents, coContribution, lowIncomeOffset: lowIncomeSuper,
      intoFund: concessional - contributionsTax + input.superAfterTaxCents + coContribution + lowIncomeSuper,
      cap, capLeft: positive(cap - concessional), overCap, division293, afterTaxCap: year.super.nonConcessionalCap * 100,
    },
    packaging: { carBeforeTax: carFromPay, carAfterTax, carExempt, reportable, overLimit: positive(packagedFromPay - packagedLimit), limit: packagedLimit },
    family: benefit,
    package: grossPay + employerSuper,
  };
}
