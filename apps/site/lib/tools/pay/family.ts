/** Family Tax Benefit, from the Family Assistance Guide. A yearly estimate in cents. */
import { FAMILY_TAX_BENEFIT as FTB } from "./rates";

export interface FamilyInput {
  /** Children by age group: under 5, 5 to 12, and 13 to 19 while studying. */
  readonly under5: number; readonly from5: number; readonly from13: number;
  readonly couple: boolean;
  /** Adjusted taxable income of each parent, in dollars. */
  readonly income: number; readonly partnerIncome: number;
  /** Share of nights the children are in this parent's care, as a whole percentage. */
  readonly care: number;
  readonly childSupportReceived: number;
}
export interface FamilyBenefit {
  readonly partA: number; readonly partB: number; readonly supplements: number;
  readonly total: number; readonly fortnight: number;
}

/** The share of the full rate paid for a percentage of care. */
export function careShare(percent: number): number {
  if (percent < 35) return 0;
  if (percent < 48) return 0.25 + (percent - 35) * 0.02;
  if (percent <= 52) return 0.5;
  if (percent <= 65) return 0.51 + (percent - 53) * 0.02;
  return 1;
}

export function familyTaxBenefit(input: FamilyInput): FamilyBenefit {
  const children = input.under5 + input.from5 + input.from13;
  const share = careShare(input.care);
  const none = { partA: 0, partB: 0, supplements: 0, total: 0, fortnight: 0 };
  if (children === 0 || share === 0) return none;
  const a = FTB.partA, b = FTB.partB;
  const familyIncome = input.income + (input.couple ? input.partnerIncome : 0);

  const supplementA = familyIncome <= a.supplementIncome ? a.supplement * children : 0;
  const standard = ((input.under5 + input.from5) * a.under13 + input.from13 * a.teen + supplementA) * share;
  const base = (a.base * children + supplementA) * share;
  const overHigher = Math.max(0, familyIncome - a.higherFreeArea) * a.higherTaper;
  const overLower = Math.max(0, Math.min(familyIncome, a.higherFreeArea) - a.freeArea) * a.lowerTaper;
  // Child support counts against the part of the rate above the base rate only.
  const maintenanceFree = FTB.maintenance.freeArea + FTB.maintenance.perExtraChild * (children - 1);
  const maintenance = Math.max(0, input.childSupportReceived - maintenanceFree) * FTB.maintenance.taper;
  const afterMaintenance = Math.max(Math.min(standard, base), standard - maintenance);
  const partAWhole = Math.max(0, afterMaintenance - overLower - overHigher, base - overHigher);
  const supplementShare = standard > 0 ? (supplementA * share) / standard : 0;

  // Part B follows the youngest child. A couple stops qualifying once that child turns 13.
  const youngestUnder5 = input.under5 > 0;
  const partBChild = youngestUnder5 || input.from5 > 0 || !input.couple;
  const primary = input.couple ? Math.max(input.income, input.partnerIncome) : input.income;
  const secondary = input.couple ? Math.min(input.income, input.partnerIncome) : 0;
  let partBWhole = 0;
  if (partBChild && primary <= b.primaryIncome) {
    const rate = (youngestUnder5 ? b.under5 : b.older) + b.supplement;
    partBWhole = Math.max(0, rate * share - Math.max(0, secondary - b.secondaryFree) * b.taper);
  }
  const partBRate = (youngestUnder5 ? b.under5 : b.older) + b.supplement;
  const supplements = partAWhole * supplementShare + (partBWhole * b.supplement) / partBRate;
  const cents = (dollars: number) => Math.round(dollars * 100);
  const total = cents(partAWhole) + cents(partBWhole);
  return {
    partA: cents(partAWhole), partB: cents(partBWhole), supplements: cents(supplements), total,
    fortnight: Math.round(((total - cents(supplements)) / 365) * 14),
  };
}
