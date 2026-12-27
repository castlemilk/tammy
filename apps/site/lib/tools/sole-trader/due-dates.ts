/** When GST, instalments and the tax bill fall due, with the year's amounts spread evenly. */
import { quarterlyBasReference, type BasQuarter } from "../simpler-bas";
import type { SoleTraderResult } from "./calculate";

export type GstCycle = "quarter" | "month" | "year";
export interface Due {
  readonly id: string;
  /** Null when it repeats, and `when` says how. */
  readonly date: string | null; readonly when?: string;
  readonly label: string; readonly covers: string;
  readonly gst: number; readonly instalment: number;
  /** Below zero is money back. */
  readonly total: number;
}

/** An activity statement due on a weekend can wait for Monday. Public holidays aren't checked. */
export function nextWeekday(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  const day = date.getUTCDay();
  if (day === 6) date.setUTCDate(date.getUTCDate() + 2);
  if (day === 0) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** Four parts that add back to the whole; the last takes any odd cents. */
function quarters(cents: number): readonly number[] {
  const each = Math.trunc(cents / 4);
  return [each, each, each, cents - each * 3];
}

export function dueDates(result: SoleTraderResult, cycle: GstCycle, instalmentCents: number): readonly Due[] {
  const { input, gst, tax } = result;
  const start = Number(input.year.slice(0, 4));
  const gstQuarters = input.gstRegistered && cycle === "quarter" ? quarters(gst.net) : [0, 0, 0, 0];
  const dues: Due[] = [];
  if (input.gstRegistered && cycle === "month") {
    const each = Math.round(gst.net / 12);
    dues.push({ id: "monthly", date: null, when: "The 21st of each month", label: "Activity statement", covers: "GST for the month before", gst: each, instalment: 0, total: each });
  }
  if ((input.gstRegistered && cycle === "quarter") || instalmentCents > 0) {
    // Someone who reports GST monthly pays instalments on the 21st too.
    const monthly = input.gstRegistered && cycle === "month";
    for (const quarter of [1, 2, 3, 4] as const satisfies readonly BasQuarter[]) {
      const reference = quarterlyBasReference(start, quarter);
      const date = monthly ? [`${start}-10-21`, `${start + 1}-01-21`, `${start + 1}-04-21`, `${start + 1}-07-21`][quarter - 1]! : reference.standardDueDate;
      const gstPart = gstQuarters[quarter - 1]!;
      dues.push({
        id: `q${quarter}`, date: nextWeekday(date), label: input.gstRegistered ? "Activity statement" : "PAYG instalment",
        covers: reference.period.replace("–", " to "), gst: gstPart, instalment: instalmentCents, total: gstPart + instalmentCents,
      });
    }
  }
  if (input.gstRegistered && cycle === "year")
    dues.push({ id: "yearly", date: nextWeekday(`${start + 1}-10-31`), label: "Annual GST return", covers: "GST for the whole year", gst: gst.net, instalment: 0, total: gst.net });
  const left = tax.bill - instalmentCents * 4;
  dues.push({
    id: "return", date: `${start + 1}-11-21`, label: left < 0 ? "Tax refund, after your return" : "Tax bill, after your return",
    covers: instalmentCents > 0 ? "The year’s tax, less your instalments" : "The year’s tax", gst: 0, instalment: 0, total: left,
  });
  return dues;
}
