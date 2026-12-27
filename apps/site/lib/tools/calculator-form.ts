/** What every form-based calculator needs: reading what people type, links, spreadsheets and shares. */
import { aud } from "./calculations";

/** "$90,000", "90k" and "90 000.50" are all fine. Empty is nothing; anything else is a mistake. */
export function readMoney(text: string): number | null {
  const cleaned = text.trim().replace(/[$,\s]/g, "").toLowerCase();
  if (cleaned === "") return 0;
  const match = /^(\d{1,8}(?:\.\d{1,2})?|\.\d{1,2})(k?)$/.exec(cleaned);
  if (!match) return null;
  const cents = Math.round(Number(match[1]) * (match[2] ? 100_000 : 100));
  return cents <= 1_000_000_000 ? cents : null;
}
export const MONEY_ERROR = "Use dollars and cents, like 1,250.00.";

export function readNumber(text: string, most: number, whole = false): number | null {
  const cleaned = text.trim().replace(/%$/, "").replaceAll(",", "").trim();
  if (cleaned === "") return 0;
  if (!(whole ? /^\d{1,6}$/ : /^\d{1,6}(?:\.\d{1,3})?$/).test(cleaned)) return null;
  const value = Number(cleaned);
  return value <= most ? value : null;
}

/** Whole dollars without ".00"; cents only when there are some. */
export function money(cents: number): string {
  return aud(cents).replace(/\.00$/, "");
}

type Flat = object;
type ChoiceTable = Readonly<Record<string, readonly string[]>>;

/** A link holds only what differs from the starting form. Lists are left to the caller. */
export function formParams(form: Flat, start: Flat): URLSearchParams {
  const params = new URLSearchParams();
  const now = form as Record<string, unknown>;
  for (const [key, first] of Object.entries(start)) {
    const value = now[key];
    if (value === first) continue;
    if (typeof value === "boolean") params.set(key, value ? "1" : "0");
    else if (typeof value === "string") params.set(key, value);
  }
  return params;
}

/** Read a link back, ignoring anything the form doesn't have. */
export function formFromParams<Form extends Flat>(params: URLSearchParams, start: Form, choices: ChoiceTable): Form {
  const form = { ...start } as Record<string, unknown>;
  for (const [key, value] of params) {
    if (Object.hasOwn(choices, key)) {
      if (choices[key]!.includes(value)) form[key] = value;
    } else if (!Object.hasOwn(start, key)) continue;
    else if (typeof form[key] === "boolean") form[key] = value === "1";
    else if (typeof form[key] === "string") form[key] = value.slice(0, 20);
  }
  return form as Form;
}

const csvCell = (value: string) => (/[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
/** Opens in Excel, Numbers or Google Sheets. */
export function toCsv(lines: readonly (readonly string[])[]): string {
  return lines.map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
/** Amounts as plain numbers, so they can be added up. */
export const plainAmount = (cents: number) => (cents / 100).toFixed(2);

export interface DollarShare { readonly id: string; readonly label: string; readonly cents: number }
/** Whole cents in the dollar that always add to 100. Empty when there's nothing to split, or a part is negative. */
export function shareDollar<Part extends DollarShare>(parts: readonly Part[]): readonly (Part & { readonly share: number })[] {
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
