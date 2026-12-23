import { calculateInvoice, type InvoiceTotals } from "@tammy/invoices/model";
import { parseAudCents, parseQuantityMilli } from "./calculations";

/**
 * The invoice model reports the field it stopped at, such as
 * "lines[0].description: is required". That is right for a log and wrong for a
 * person filling in a form, so the web tools say the same thing in plain words.
 */
const FIELDS: Record<string, string> = {
  number: "the invoice number",
  issueDate: "the issue date",
  dueDate: "the due date",
  customerName: "the customer name",
  customerAddress: "the customer address",
  customerAbn: "the customer ABN",
  sellerAddress: "your business address",
  "seller ABN": "your ABN",
  "business ABN": "your ABN",
  "seller.name": "your business name",
  "seller.abn": "your ABN",
  notes: "the notes",
  paymentInstructions: "the payment instructions",
  description: "a description",
  quantityMilli: "a quantity",
  unitPriceMinor: "a unit price",
};
const REASONS: Record<string, string> = {
  "cannot precede issueDate": "It can’t be earlier than the first date.",
  "must contain a valid 11-digit ABN": "It needs 11 digits.",
  "has an invalid ABN checksum": "Those 11 digits aren’t a valid ABN, so one may be mistyped.",
};

export function plainDocumentError(message: string): string {
  const match = /^(?:lines\[(\d+)\]\.)?([A-Za-z. ]+): (.+)$/.exec(message);
  const name = match?.[2] ? FIELDS[match[2]] : undefined;
  if (!match || !name) return message;
  const reason = match[3] ?? "";
  const text = reason === "is required"
    ? `add ${name}.`
    : `check ${name}. ${REASONS[reason] ?? `It ${reason}.`}`;
  return match[1] === undefined
    ? text.charAt(0).toUpperCase() + text.slice(1)
    : `Item ${Number(match[1]) + 1}: ${text}`;
}

/** One sentence naming everything still blank, in the order the form asks for it. */
export function missingDetails(fields: readonly (readonly [string, string])[]): string {
  const blank = fields.filter(([, value]) => !value.trim()).map(([label]) => label);
  if (!blank.length) return "";
  return `Add ${new Intl.ListFormat("en-AU", { type: "conjunction" }).format(blank)}.`;
}

/**
 * Totals for the live preview, from the amounts alone. The document itself still goes
 * through the full validator before anything is generated.
 */
export function previewTotals(
  rows: readonly { readonly quantity: string; readonly price: string; readonly treatment: "taxable" | "gst-free" }[],
  gstRegistered: boolean,
): { readonly unitPrices: readonly number[]; readonly totals: InvoiceTotals } | null {
  const lines = [];
  for (const row of rows) {
    const quantityMilli = parseQuantityMilli(row.quantity);
    const unitPriceMinor = parseAudCents(row.price);
    if (quantityMilli === null || unitPriceMinor === null || unitPriceMinor > 100_000_000) return null;
    lines.push({
      description: "Preview", quantityMilli, unitPriceMinor,
      taxTreatment: gstRegistered ? row.treatment : "out-of-scope" as const,
    });
  }
  try {
    const totals = calculateInvoice({
      number: "", issueDate: "", dueDate: "", customerName: "", customerAddress: "",
      sellerAddress: "", gstRegistered, notes: "", paymentInstructions: "", lines,
    });
    return { unitPrices: lines.map((line) => line.unitPriceMinor), totals };
  } catch {
    return null;
  }
}
