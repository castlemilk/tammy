/**
 * What the sole trader calculator needs on top of the pay calculator's yearly rates (../pay/rates.ts):
 * GST, the small business offset's limits, loss rules, set-rate deductions and due dates.
 *
 * Read from the Australian Government pages in SOURCES on 27 December 2026. Brackets, offsets, Medicare,
 * study loans and super caps come from the pay calculator, so there's one place to update each year.
 */
import { SOURCES as PAY_SOURCES, type PayYear, type Source } from "../pay/rates";

export const SOLE_TRADER_YEARS = ["2024-25", "2025-26", "2026-27", "2027-28"] as const satisfies readonly PayYear[];
export type SoleTraderYear = (typeof SOLE_TRADER_YEARS)[number];
export const DEFAULT_SOLE_TRADER_YEAR: SoleTraderYear = "2026-27";
export const SOLE_TRADER_RATES_READ_ON = "27 December 2026";

/** Registration is compulsory once GST turnover, which leaves GST out, is this much in 12 months. */
export const GST_THRESHOLD = 75_000;
export const GST_REGISTER_WITHIN_DAYS = 21;

/** The offset is for businesses turning over less than this. */
export const SMALL_BUSINESS_TURNOVER = 5_000_000;

/** Non-commercial losses: the income requirement, and the assessable income test. */
export const LOSS_RULES = { incomeBelow: 250_000, salesFrom: 20_000 } as const;

export interface SetRates {
  /** Dollars a business kilometre, for up to `CAR_KILOMETRES` in one car. */
  readonly kilometre: number;
  /** Dollars an hour worked from home. */
  readonly homeHour: number;
  /** What this year still borrows from an earlier one. */
  readonly heldOver?: string;
}
export const CAR_KILOMETRES = 5_000;
export const SET_RATES: Record<SoleTraderYear, SetRates> = {
  "2024-25": { kilometre: 0.88, homeHour: 0.70 },
  "2025-26": { kilometre: 0.88, homeHour: 0.70 },
  // Car: Determination F2026L00785, for 2026–27 only. Home: the ATO's page stops at 2025–26.
  "2026-27": { kilometre: 0.91, homeHour: 0.70, heldOver: "The ATO’s page doesn’t list a 2026–27 rate for working from home yet, so this uses 2025–26’s 70c." },
  "2027-28": { kilometre: 0.91, homeHour: 0.70, heldOver: "The set rates for cars and working from home aren’t out for 2027–28, so these are the latest ones." },
};

/** All three put an individual onto PAYG instalments after a return. */
export const INSTALMENT_ENTRY = { instalmentIncome: 4_000, taxPayable: 1_000, notionalTax: 500 } as const;
/** The ATO's yearly uplift on instalment amounts, for 2026–27. */
export const INSTALMENT_UPLIFT = { year: "2026–27", percent: 5 } as const;

const payRate = (label: string) => PAY_SOURCES.find((source) => source.label === label)!;
/** Shown on the page, so a reader can check any figure. */
export const SOLE_TRADER_SOURCES: readonly Source[] = [
  { label: "Registering for GST", href: "https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst/registering-for-gst", covers: "The $75,000 threshold and the 21 days" },
  { label: "Activity statement due dates", href: "https://www.ato.gov.au/businesses-and-organisations/preparing-lodging-and-paying/business-activity-statements-bas/due-dates-for-lodging-and-paying-your-bas", covers: "Monthly, quarterly and yearly GST" },
  { label: "Starting PAYG instalments", href: "https://www.ato.gov.au/businesses-and-organisations/income-deductions-and-concessions/payg-instalments/starting-payg-instalments", covers: "When the ATO asks you to pay as you go" },
  { label: "GDP adjustment for 2026–27", href: "https://softwaredevelopers.ato.gov.au/GDPupliftfactor", covers: "The yearly uplift on instalment amounts" },
  { label: "Small business income tax offset", href: "https://www.ato.gov.au/businesses-and-organisations/income-deductions-and-concessions/income-and-deductions-for-business/concessions-offsets-and-rebates/small-business-income-tax-offset", covers: "16% of the tax on business profit, up to $1,000" },
  { label: "Offset or defer a loss", href: "https://www.ato.gov.au/businesses-and-organisations/income-deductions-and-concessions/losses/non-commercial-losses/offset-or-defer-the-loss-individuals-or-sole-traders", covers: "When a loss can reduce tax on a wage" },
  { label: "The four loss tests", href: "https://www.ato.gov.au/businesses-and-organisations/income-deductions-and-concessions/losses/non-commercial-losses/offset-or-defer-the-loss-individuals-or-sole-traders/four-tests", covers: "Sales, profits, property and other assets" },
  { label: "Cents per kilometre, 2026–27", href: "https://www.legislation.gov.au/F2026L00785/asmade/2026-06-23/es/original/pdf", covers: "91c, and the 88c it replaced" },
  { label: "Motor vehicle expenses", href: "https://www.ato.gov.au/tax-and-super-professionals/for-tax-professionals/prepare-and-lodge/tax-time/tax-time-toolkits/tax-time-toolkit-small-business/small-business-guides/motor-vehicle-expenses", covers: "The 5,000 kilometre limit" },
  { label: "Working from home, fixed rate", href: "https://www.ato.gov.au/individuals-and-families/income-deductions-offsets-and-records/deductions-you-can-claim/work-related-deductions/working-from-home-expenses/fixed-rate-method", covers: "70c an hour" },
  { label: "Instant asset write-off", href: "https://www.ato.gov.au/businesses-and-organisations/income-deductions-and-concessions/depreciation-and-capital-expenses-and-allowances/simpler-depreciation-for-small-business/instant-asset-write-off", covers: "Equipment under $20,000" },
  { label: "Income tests", href: "https://www.ato.gov.au/individuals-and-families/income-deductions-offsets-and-records/income-tests", covers: "Why super you claim still counts for a study loan" },
  { label: "When a tax bill is due", href: "https://www.ato.gov.au/individuals-and-families/your-tax-return/instructions-to-complete-your-tax-return/mytax-instructions/2026/mytax-2026-estimate", covers: "21 November, if you lodge your own return" },
  payRate("Resident tax rates"), payRate("Medicare levy reduction"), payRate("Medicare levy surcharge"),
  payRate("Study loan repayment rates"), payRate("Standard deduction"), payRate("Super contribution caps"),
  { label: "Working Australians tax offset", href: "https://www.legislation.gov.au/C2026A00049/asmade/2026-06-26/text/1/epub/OEBPS/document_1/document_1.html", covers: "Includes sole traders’ profit, from 2027–28" },
];
