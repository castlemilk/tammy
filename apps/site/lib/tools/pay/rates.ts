/**
 * Every rate and threshold the pay calculator uses, by income year.
 *
 * Read from the Australian Government pages listed in SOURCES on 27 December 2026.
 * Nothing here comes from another calculator. When a year has no published figure yet,
 * the entry says which figure it holds over, and `heldOver` tells the page to say so.
 * Amounts are whole dollars; the calculation itself runs in cents.
 */
export const PAY_YEARS = ["2021-22", "2022-23", "2023-24", "2024-25", "2025-26", "2026-27", "2027-28"] as const;
export type PayYear = (typeof PAY_YEARS)[number];
export const DEFAULT_PAY_YEAR: PayYear = "2026-27";
export const RATES_READ_ON = "27 December 2026";

/** [taxed above this many dollars, rate on each dollar above it] */
export type Bracket = readonly [over: number, rate: number];
/** ATO withholding coefficients: earnings less than `below`, then y = a × x − b. */
export type Coefficient = readonly [below: number, a: number, b: number];
/** [repayment income or weekly earnings from, percentage of all of it] */
export type LoanBand = readonly [from: number, percent: number];

const TOP = Number.POSITIVE_INFINITY;

export interface WithholdingTable {
  /** Tax-free threshold claimed. */
  readonly claimed: readonly Coefficient[];
  /** Threshold not claimed, such as a second job. */
  readonly notClaimed: readonly Coefficient[];
  readonly foreign: readonly Coefficient[];
  readonly fullExemption: readonly Coefficient[];
  readonly halfExemption: readonly Coefficient[];
}

export type LoanWithholding =
  | { readonly kind: "marginal"; readonly claimed: readonly Coefficient[]; readonly notClaimed: readonly Coefficient[] }
  | { readonly kind: "flat"; readonly claimed: readonly LoanBand[]; readonly notClaimed: readonly LoanBand[] };

export type LoanRepayment =
  | { readonly kind: "marginal"; readonly bands: readonly Bracket[]; readonly wholeIncomeFrom: number; readonly wholeIncomeRate: number }
  | { readonly kind: "flat"; readonly bands: readonly LoanBand[] };

export interface YearRates {
  readonly resident: readonly Bracket[];
  readonly foreign: readonly Bracket[];
  readonly workingHoliday: readonly Bracket[];
  /** Low and middle income tax offset, which ended after 2021–22. */
  readonly lmito: boolean;
  readonly medicare: {
    readonly single: number; readonly family: number; readonly perChild: number;
    readonly seniorSingle: number; readonly seniorFamily: number;
  };
  /** Singles' income tiers for the Medicare levy surcharge. Families double them. */
  readonly surcharge: readonly [number, number, number];
  readonly loan: LoanRepayment;
  readonly withholding: WithholdingTable | null;
  readonly loanWithholding: LoanWithholding | null;
  readonly super: {
    readonly guarantee: number;
    /** Ordinary earnings an employer must pay super on, for the whole year. */
    readonly maximumBase: number;
    readonly concessionalCap: number; readonly nonConcessionalCap: number;
    readonly coContributionLower: number; readonly coContributionUpper: number;
    readonly listoMaximum: number; readonly listoIncome: number;
  };
  /** The standard $1,000 deduction, from 2026–27. */
  readonly standardDeduction: number;
  /** Working Australians Tax Offset, from 2027–28. */
  readonly workersOffset: number;
  /** Luxury car tax threshold for fuel-efficient cars; a dearer electric car isn't FBT exempt. 0 before the exemption began. */
  readonly fuelEfficientCarThreshold: number;
  /** What this year still borrows from an earlier one. */
  readonly heldOver?: string;
}

const RESIDENT_TO_2024: readonly Bracket[] = [[18_200, 0.19], [45_000, 0.325], [120_000, 0.37], [180_000, 0.45]];
const FOREIGN_TO_2024: readonly Bracket[] = [[0, 0.325], [120_000, 0.37], [180_000, 0.45]];
const HOLIDAY_TO_2024: readonly Bracket[] = [[0, 0.15], [45_000, 0.325], [120_000, 0.37], [180_000, 0.45]];
const residentFrom2024 = (lowest: number): readonly Bracket[] => [[18_200, lowest], [45_000, 0.30], [135_000, 0.37], [190_000, 0.45]];
const FOREIGN_FROM_2024: readonly Bracket[] = [[0, 0.30], [135_000, 0.37], [190_000, 0.45]];
const HOLIDAY_FROM_2024: readonly Bracket[] = [[0, 0.15], [45_000, 0.30], [135_000, 0.37], [190_000, 0.45]];

/** Schedule 1, 13 October 2020 to 30 June 2024. */
const WITHHOLDING_TO_2024: WithholdingTable = {
  claimed: [[359, 0, 0], [438, 0.19, 68.3462], [548, 0.29, 112.1942], [721, 0.21, 68.3465], [865, 0.2190, 74.8369], [1282, 0.3477, 186.2119], [2307, 0.3450, 182.7504], [3461, 0.39, 286.5965], [TOP, 0.47, 563.5196]],
  notClaimed: [[88, 0.19, 0.19], [371, 0.2348, 3.9639], [515, 0.2190, -1.9003], [932, 0.3477, 64.4297], [1957, 0.3450, 61.9132], [3111, 0.39, 150.0093], [TOP, 0.47, 398.9324]],
  foreign: [[2307, 0.3250, 0.3250], [3461, 0.37, 103.8462], [TOP, 0.45, 380.7692]],
  fullExemption: [[359, 0, 0], [721, 0.19, 68.3462], [865, 0.1990, 74.8365], [1282, 0.3277, 186.2115], [2307, 0.3250, 182.75], [3461, 0.37, 286.5962], [TOP, 0.45, 563.5192]],
  halfExemption: [[359, 0, 0], [721, 0.19, 68.3462], [739, 0.1990, 74.8365], [865, 0.2490, 111.8308], [924, 0.3777, 223.2058], [1282, 0.3377, 186.2119], [2307, 0.3350, 182.7504], [3461, 0.38, 286.5965], [TOP, 0.46, 563.5196]],
};
/** Schedule 1, 1 July 2024 to 30 June 2026. */
const WITHHOLDING_2024_TO_2026: WithholdingTable = {
  claimed: [[361, 0, 0], [500, 0.16, 57.8462], [625, 0.26, 107.8462], [721, 0.18, 57.8462], [865, 0.1890, 64.3365], [1282, 0.3227, 180.0385], [2596, 0.32, 176.5769], [3653, 0.39, 358.3077], [TOP, 0.47, 650.6154]],
  notClaimed: [[150, 0.16, 0.16], [371, 0.2117, 7.7550], [515, 0.1890, -0.6702], [932, 0.3227, 68.2367], [2246, 0.32, 65.7202], [3303, 0.39, 222.9510], [TOP, 0.47, 487.2587]],
  foreign: [[2596, 0.30, 0.30], [3653, 0.37, 181.7308], [TOP, 0.45, 474.0385]],
  fullExemption: [[361, 0, 0], [721, 0.16, 57.8462], [865, 0.1690, 64.3365], [1282, 0.3027, 180.0385], [2596, 0.30, 176.5769], [3653, 0.37, 358.3077], [TOP, 0.45, 650.6154]],
  halfExemption: [[361, 0, 0], [721, 0.16, 57.8462], [843, 0.1690, 64.3365], [865, 0.2190, 106.4962], [1053, 0.3527, 222.1981], [1282, 0.3127, 180.0385], [2596, 0.31, 176.5769], [3653, 0.38, 358.3077], [TOP, 0.46, 650.6154]],
};
/** Schedule 1, from 1 July 2026. */
const WITHHOLDING_FROM_2026: WithholdingTable = {
  claimed: [[362, 0, 0], [538, 0.15, 54.3462], [673, 0.25, 108.2135], [721, 0.17, 54.3473], [865, 0.1790, 60.8377], [1282, 0.3227, 185.1935], [2596, 0.32, 181.7319], [3653, 0.39, 363.4627], [TOP, 0.47, 655.7704]],
  notClaimed: [[188, 0.15, 0.15], [371, 0.2084, 11.0185], [515, 0.1790, 0.1066], [932, 0.3227, 74.1674], [2246, 0.32, 71.6508], [3303, 0.39, 228.8816], [TOP, 0.47, 493.1893]],
  foreign: [[2596, 0.30, 0.30], [3653, 0.37, 181.7308], [TOP, 0.45, 474.0385]],
  fullExemption: [[362, 0, 0], [721, 0.15, 54.3462], [865, 0.1590, 60.8365], [1282, 0.3027, 185.1923], [2596, 0.30, 181.7308], [3653, 0.37, 363.4615], [TOP, 0.45, 655.7692]],
  halfExemption: [[362, 0, 0], [721, 0.15, 54.3462], [865, 0.1590, 60.8365], [908, 0.3027, 185.1923], [1135, 0.3527, 230.6135], [1282, 0.3127, 185.1923], [2596, 0.31, 181.7308], [3653, 0.38, 363.4615], [TOP, 0.46, 655.7692]],
};

const LOAN_PERCENTS = [1, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10] as const;
const flatLoan = (thresholds: readonly number[]): readonly LoanBand[] =>
  thresholds.map((from, index) => [from, LOAN_PERCENTS[index] as number]);
/**
 * Schedule 8's weekly bands are the yearly thresholds over 52, whole dollars. Without the tax-free
 * threshold each band starts $350 lower. Checked against the published 2023–24 and 2024–25 tables.
 */
const weeklyLoan = (thresholds: readonly number[]): LoanWithholding => ({
  kind: "flat",
  claimed: flatLoan(thresholds.map((value) => Math.floor(value / 52))),
  notClaimed: flatLoan(thresholds.map((value) => Math.floor(value / 52) - 350)),
});
const LOAN_2021 = [47_014, 54_283, 57_539, 60_992, 64_652, 68_530, 72_642, 77_002, 81_621, 86_519, 91_710, 97_213, 103_046, 109_228, 115_782, 122_729, 130_093, 137_898];
const LOAN_2022 = [48_361, 55_837, 59_187, 62_739, 66_503, 70_493, 74_723, 79_207, 83_959, 88_997, 94_337, 99_997, 105_997, 112_356, 119_098, 126_244, 133_819, 141_848];
const LOAN_2023 = [51_550, 59_519, 63_090, 66_876, 70_889, 75_141, 79_650, 84_430, 89_495, 94_866, 100_558, 106_591, 112_986, 119_765, 126_951, 134_569, 142_643, 151_201];
const LOAN_2024 = [54_435, 62_851, 66_621, 70_619, 74_856, 79_347, 84_108, 89_155, 94_504, 100_175, 106_186, 112_557, 119_310, 126_468, 134_057, 142_101, 150_627, 159_664];
const LOAN_2026: LoanRepayment = { kind: "marginal", bands: [[69_528, 0.15], [129_717, 0.17]], wholeIncomeFrom: 186_051, wholeIncomeRate: 0.10 };

const MEDICARE_2025 = { single: 28_011, family: 47_238, perChild: 4_338, seniorSingle: 44_268, seniorFamily: 61_623 } as const;

export const RATES: Record<PayYear, YearRates> = {
  "2021-22": {
    resident: RESIDENT_TO_2024, foreign: FOREIGN_TO_2024, workingHoliday: HOLIDAY_TO_2024, lmito: true,
    medicare: { single: 23_365, family: 39_402, perChild: 3_619, seniorSingle: 36_925, seniorFamily: 51_401 },
    surcharge: [90_000, 105_000, 140_000],
    loan: { kind: "flat", bands: flatLoan(LOAN_2021) },
    withholding: WITHHOLDING_TO_2024, loanWithholding: weeklyLoan(LOAN_2021),
    super: { guarantee: 0.10, maximumBase: 58_920 * 4, concessionalCap: 27_500, nonConcessionalCap: 110_000, coContributionLower: 41_112, coContributionUpper: 56_112, listoMaximum: 500, listoIncome: 37_000 },
    standardDeduction: 0, workersOffset: 0, fuelEfficientCarThreshold: 0,
  },
  "2022-23": {
    resident: RESIDENT_TO_2024, foreign: FOREIGN_TO_2024, workingHoliday: HOLIDAY_TO_2024, lmito: false,
    medicare: { single: 24_276, family: 40_939, perChild: 3_760, seniorSingle: 38_365, seniorFamily: 53_406 },
    surcharge: [90_000, 105_000, 140_000],
    loan: { kind: "flat", bands: flatLoan(LOAN_2022) },
    withholding: WITHHOLDING_TO_2024, loanWithholding: weeklyLoan(LOAN_2022),
    super: { guarantee: 0.105, maximumBase: 60_220 * 4, concessionalCap: 27_500, nonConcessionalCap: 110_000, coContributionLower: 42_016, coContributionUpper: 57_016, listoMaximum: 500, listoIncome: 37_000 },
    standardDeduction: 0, workersOffset: 0, fuelEfficientCarThreshold: 84_916,
  },
  "2023-24": {
    resident: RESIDENT_TO_2024, foreign: FOREIGN_TO_2024, workingHoliday: HOLIDAY_TO_2024, lmito: false,
    medicare: { single: 26_000, family: 43_846, perChild: 4_027, seniorSingle: 41_089, seniorFamily: 57_198 },
    surcharge: [93_000, 108_000, 144_000],
    loan: { kind: "flat", bands: flatLoan(LOAN_2023) },
    withholding: WITHHOLDING_TO_2024, loanWithholding: weeklyLoan(LOAN_2023),
    super: { guarantee: 0.11, maximumBase: 62_270 * 4, concessionalCap: 27_500, nonConcessionalCap: 110_000, coContributionLower: 43_445, coContributionUpper: 58_445, listoMaximum: 500, listoIncome: 37_000 },
    standardDeduction: 0, workersOffset: 0, fuelEfficientCarThreshold: 89_332,
  },
  "2024-25": {
    resident: residentFrom2024(0.16), foreign: FOREIGN_FROM_2024, workingHoliday: HOLIDAY_FROM_2024, lmito: false,
    medicare: { single: 27_222, family: 45_907, perChild: 4_216, seniorSingle: 43_020, seniorFamily: 59_886 },
    surcharge: [97_000, 113_000, 151_000],
    loan: { kind: "flat", bands: flatLoan(LOAN_2024) },
    withholding: WITHHOLDING_2024_TO_2026, loanWithholding: weeklyLoan(LOAN_2024),
    super: { guarantee: 0.115, maximumBase: 65_070 * 4, concessionalCap: 30_000, nonConcessionalCap: 120_000, coContributionLower: 45_400, coContributionUpper: 60_400, listoMaximum: 500, listoIncome: 37_000 },
    standardDeduction: 0, workersOffset: 0, fuelEfficientCarThreshold: 91_387,
  },
  "2025-26": {
    resident: residentFrom2024(0.16), foreign: FOREIGN_FROM_2024, workingHoliday: HOLIDAY_FROM_2024, lmito: false,
    medicare: MEDICARE_2025, surcharge: [101_000, 118_000, 158_000],
    loan: { kind: "marginal", bands: [[67_000, 0.15], [125_000, 0.17]], wholeIncomeFrom: 179_286, wholeIncomeRate: 0.10 },
    withholding: WITHHOLDING_2024_TO_2026,
    // The table in force from 24 September 2025. Pays before that date used the older bands.
    loanWithholding: {
      kind: "marginal",
      claimed: [[1288, 0, 0], [2403, 0.15, 193.2692], [3447, 0.17, 241.3462], [TOP, 0.10, 0]],
      notClaimed: [[938, 0, 0], [2053, 0.15, 140.7692], [2597, 0.17, 181.8462], [TOP, 0.10, 0]],
    },
    super: { guarantee: 0.12, maximumBase: 62_500 * 4, concessionalCap: 30_000, nonConcessionalCap: 120_000, coContributionLower: 47_488, coContributionUpper: 62_488, listoMaximum: 500, listoIncome: 37_000 },
    standardDeduction: 0, workersOffset: 0, fuelEfficientCarThreshold: 91_387,
  },
  "2026-27": {
    resident: residentFrom2024(0.15), foreign: FOREIGN_FROM_2024, workingHoliday: HOLIDAY_FROM_2024, lmito: false,
    medicare: MEDICARE_2025, surcharge: [105_000, 123_000, 164_000],
    loan: LOAN_2026,
    withholding: WITHHOLDING_FROM_2026,
    loanWithholding: {
      kind: "marginal",
      claimed: [[1337, 0, 0], [2494, 0.15, 200.5615], [3577, 0.17, 250.4527], [TOP, 0.10, 0]],
      notClaimed: [[987, 0, 0], [2144, 0.15, 148.0615], [2727, 0.17, 190.9527], [TOP, 0.10, 0]],
    },
    super: { guarantee: 0.12, maximumBase: 270_830, concessionalCap: 32_500, nonConcessionalCap: 130_000, coContributionLower: 49_293, coContributionUpper: 64_293, listoMaximum: 500, listoIncome: 37_000 },
    standardDeduction: 1_000, workersOffset: 0, fuelEfficientCarThreshold: 91_661,
    heldOver: "The Medicare levy low-income thresholds for 2026–27 aren’t published yet, so this uses the 2025–26 ones.",
  },
  "2027-28": {
    resident: residentFrom2024(0.14), foreign: FOREIGN_FROM_2024, workingHoliday: HOLIDAY_FROM_2024, lmito: false,
    medicare: MEDICARE_2025, surcharge: [105_000, 123_000, 164_000],
    loan: LOAN_2026,
    withholding: null, loanWithholding: null,
    super: { guarantee: 0.12, maximumBase: 270_830, concessionalCap: 32_500, nonConcessionalCap: 130_000, coContributionLower: 49_293, coContributionUpper: 64_293, listoMaximum: 810, listoIncome: 45_000 },
    standardDeduction: 1_000, workersOffset: 250, fuelEfficientCarThreshold: 91_661,
    heldOver: "2027–28 is an early look. Its 14% rate and tax offset are law, but the thresholds that move each year are still the 2026–27 ones, and the ATO hasn’t published pay tables for it.",
  },
};

/** Low income tax offset, unchanged across these years. */
export const LITO = { maximum: 700, firstFrom: 37_500, firstTaper: 0.05, secondFrom: 45_000, secondAmount: 325, secondTaper: 0.015 } as const;
export const SENIORS_OFFSET = { single: 2_230, couple: 1_602, taper: 0.125 } as const;
export const DIVISION_293_INCOME = 250_000;
export const CO_CONTRIBUTION = { maximum: 500, rate: 0.5 } as const;
export const SPOUSE_OFFSET = { rate: 0.18, contribution: 3_000, incomeFrom: 37_000, incomeTo: 40_000 } as const;
export const SMALL_BUSINESS_OFFSET = { rate: 0.16, maximum: 1_000 } as const;
export const BONUS_WITHHOLDING_LIMIT = 0.47;
/** Fringe benefits: statutory car rate, the lower gross-up used for reporting, and the capped employers. */
export const FRINGE = {
  carRate: 0.20, grossUp: 1.8868, fbtRate: 0.47, reportableOver: 2_000,
  caps: { none: 0, hospital: 17_000, charity: 30_000 },
} as const;

/** Family Tax Benefit, 1 July 2026 to 30 June 2027 only. Yearly dollars. */
export const FAMILY_TAX_BENEFIT = {
  year: "2026-27" as PayYear,
  partA: {
    under13: 6_139.30, teen: 7_989.85, base: 1_971.00, supplement: 970.90, supplementIncome: 80_000,
    freeArea: 69_131, higherFreeArea: 123_078, lowerTaper: 0.20, higherTaper: 0.30,
  },
  partB: { under5: 5_223.15, older: 3_646.35, supplement: 478.15, primaryIncome: 124_327, secondaryFree: 7_154, taper: 0.20 },
  maintenance: { freeArea: 2_080.50, perExtraChild: 693.50, taper: 0.5 },
} as const;

export interface Source { readonly label: string; readonly href: string; readonly covers: string }
/** Shown on the page, so a reader can check any figure. */
export const SOURCES: readonly Source[] = [
  { label: "Resident tax rates", href: "https://www.ato.gov.au/tax-rates-and-codes/tax-rates-australian-residents", covers: "Tax brackets for each year" },
  { label: "Foreign resident tax rates", href: "https://www.ato.gov.au/tax-rates-and-codes/tax-rates-foreign-residents", covers: "Brackets with no tax-free threshold" },
  { label: "Working holiday maker tax rates", href: "https://www.ato.gov.au/tax-rates-and-codes/tax-rates-working-holiday-makers", covers: "Visa 417 and 462 brackets" },
  { label: "Schedule 1, PAYG withholding", href: "https://www.ato.gov.au/tax-rates-and-codes/payg-withholding-schedule-1-statement-of-formulas-for-calculating-amounts-to-be-withheld/about-this-schedule", covers: "Tax taken from each pay" },
  { label: "Schedule 5, bonuses", href: "https://www.ato.gov.au/tax-rates-and-codes/schedule-5-tax-table-for-back-payments-commissions-bonuses-and-similar-payments/working-out-the-withholding-amount", covers: "Tax taken from a one-off bonus (method A)" },
  { label: "Schedule 8, study loans", href: "https://www.ato.gov.au/tax-rates-and-codes/schedule-8-statement-of-formulas-for-calculating-study-and-training-support-loans-components", covers: "Study loan amount taken from each pay" },
  { label: "Study loan repayment rates", href: "https://www.ato.gov.au/tax-rates-and-codes/study-and-training-support-loans-rates-and-repayment-thresholds", covers: "The repayment worked out at tax time" },
  { label: "Medicare levy reduction", href: "https://www.ato.gov.au/individuals-and-families/medicare-and-private-health-insurance/medicare-levy/medicare-levy-reduction/medicare-levy-reduction-for-low-income-earners", covers: "Low-income and family thresholds" },
  { label: "Medicare levy surcharge", href: "https://www.ato.gov.au/individuals-and-families/medicare-and-private-health-insurance/medicare-levy-surcharge/medicare-levy-surcharge-income-thresholds-and-rates", covers: "Income tiers without hospital cover" },
  { label: "Standard deduction", href: "https://www.ato.gov.au/individuals-and-families/income-deductions-offsets-and-records/deductions-you-can-claim/work-related-deductions/standard-deduction-for-work-related-expenses", covers: "The $1,000 for work expenses from 2026–27" },
  { label: "Seniors and pensioners tax offset", href: "https://www.ato.gov.au/individuals-and-families/income-deductions-offsets-and-records/tax-offsets/seniors-and-pensioners-tax-offset", covers: "Offset from pension age" },
  { label: "Super guarantee", href: "https://www.ato.gov.au/tax-rates-and-codes/key-superannuation-rates-and-thresholds/super-guarantee", covers: "Employer rate and earnings limit" },
  { label: "Super contribution caps", href: "https://www.ato.gov.au/tax-rates-and-codes/key-superannuation-rates-and-thresholds/contributions-caps", covers: "Before-tax and after-tax caps" },
  { label: "Government super contributions", href: "https://www.ato.gov.au/tax-rates-and-codes/key-superannuation-rates-and-thresholds/government-contributions", covers: "Co-contribution and low income offset" },
  { label: "Fringe benefits tax rates", href: "https://www.ato.gov.au/tax-rates-and-codes/fringe-benefits-tax-rates-and-thresholds", covers: "Gross-up, caps and car thresholds" },
  { label: "Family Tax Benefit rates", href: "https://guides.dss.gov.au/family-assistance-guide/3/1/1/20", covers: "Part A and Part B for 2026–27" },
  { label: "Family Tax Benefit income test", href: "https://guides.dss.gov.au/family-assistance-guide/3/1/8/20", covers: "How Part A reduces" },
];
