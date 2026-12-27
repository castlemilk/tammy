/** Public, browser-only Tammy utilities. Curated rather than scraped SEO inventory. */
export type ToolCategory = "invoicing" | "gst" | "pay" | "tax" | "bookkeeping" | "pricing" | "cashflow";

export interface PublicTool {
  readonly href: string;
  readonly name: string;
  readonly summary: string;
  readonly category: ToolCategory;
  readonly categoryLabel: string;
  readonly icon: string;
  readonly note: string;
  readonly keywords: string;
  readonly featured?: boolean;
}

export const toolCategories: ReadonlyArray<{ id: ToolCategory | "all"; label: string; description: string }> = [
  { id: "all", label: "All tools", description: "Every free tool, grouped by business task." },
  { id: "invoicing", label: "Invoicing", description: "Invoices, quotes and payment terms." },
  { id: "gst", label: "GST & BAS", description: "GST amounts, ABNs and a BAS workpaper." },
  { id: "pay", label: "Pay", description: "Take-home pay, tax and super on a wage or salary." },
  { id: "tax", label: "Tax", description: "What to set aside as a sole trader, and records for your return." },
  { id: "bookkeeping", label: "Bookkeeping", description: "Receipts and expenses, kept in your browser." },
  { id: "pricing", label: "Pricing", description: "Margin, markup and break-even." },
  { id: "cashflow", label: "Cash flow", description: "Weekly forecasts and cash runway." },
];

/** Category groups in display order, each with its tools. Used by the tools hub. */
export function toolGroups(): Array<{ id: ToolCategory; label: string; description: string; tools: PublicTool[] }> {
  return toolCategories.flatMap((item) => item.id === "all" ? [] : [{
    id: item.id, label: item.label, description: item.description,
    tools: publicTools.filter((tool) => tool.category === item.id),
  }]).filter((group) => group.tools.length > 0);
}

export const publicTools: readonly PublicTool[] = [
  {
    href: "/tools/invoice-generator",
    name: "Invoice generator",
    summary: "Build an Australian invoice with itemised GST and export a PDF to keep.",
    category: "invoicing", categoryLabel: "Invoicing", icon: "invoices",
    note: "PDF export", keywords: "invoice tax ABN document pdf", featured: true,
  },
  {
    href: "/tools/quote-generator",
    name: "Quote generator",
    summary: "Create an itemised estimate with GST and download a quote PDF.",
    category: "invoicing", categoryLabel: "Invoicing", icon: "invoices",
    note: "PDF export", keywords: "quote estimate proposal price terms printable",
  },
  {
    href: "/tools/gst-calculator",
    name: "GST calculator",
    summary: "Add GST or extract the 10% component from an inclusive amount.",
    category: "gst", categoryLabel: "GST & BAS", icon: "gst-bas",
    note: "Inclusive and exclusive", keywords: "tax gst inclusive exclusive 10 percent",
  },
  {
    href: "/tools/bas-workpaper",
    name: "Simpler BAS workpaper",
    summary: "Review a narrow G1, 1A and 1B GST example before using your official ATO statement.",
    category: "gst", categoryLabel: "GST & BAS", icon: "gst-bas",
    note: "Preparation only", keywords: "BAS self lodge activity statement worksheet 1A 1B G1",
  },
  {
    href: "/tools/pay-calculator",
    name: "Pay calculator",
    summary: "See take-home pay, tax, super and your likely refund, and compare two pays.",
    category: "pay", categoryLabel: "Pay", icon: "pay-slip",
    note: "2021–22 to 2027–28", keywords: "income tax salary wage take home net gross PAYG withholding HECS HELP super Medicare refund hourly payslip novated lease",
  },
  {
    href: "/tools/sole-trader-tax-calculator",
    name: "Sole trader tax calculator",
    summary: "See what share of every payment to put away for tax and GST, and when it falls due.",
    category: "tax", categoryLabel: "Tax", icon: "tax-jar",
    note: "2024–25 to 2027–28", keywords: "income tax self employed freelancer contractor ABN set aside GST PAYG instalments small business offset side hustle Medicare HECS HELP",
  },
  {
    href: "/tools/sole-trader-tax-checklist",
    name: "Sole trader tax checklist",
    summary: "Print and review the business records needed before lodging your individual myTax return.",
    category: "tax", categoryLabel: "Tax", icon: "review",
    note: "Printable, local only", keywords: "myTax income tax return sole trader deduction records lodge",
  },
  {
    href: "/tools/abn-checker",
    name: "ABN checker",
    summary: "Validate an 11-digit ABN checksum before consulting the official register.",
    category: "gst", categoryLabel: "GST & BAS", icon: "abn-form",
    note: "Format check only", keywords: "ABR australian business number validate",
  },
  {
    href: "/tools/invoice-due-date-calculator",
    name: "Invoice due-date calculator",
    summary: "Turn agreed calendar-day payment terms into an exact invoice due date.",
    category: "invoicing", categoryLabel: "Invoicing", icon: "review",
    note: "Payment terms", keywords: "net 30 14 days payment calendar",
  },
  {
    href: "/tools/profit-margin-calculator",
    name: "Profit margin calculator",
    summary: "Compare gross profit, markup on cost and margin on sales.",
    category: "pricing", categoryLabel: "Pricing", icon: "margin-scale",
    note: "Markup and margin", keywords: "profit gross percentage markup price",
  },
  {
    href: "/tools/break-even-calculator",
    name: "Break-even calculator",
    summary: "Find the number of units needed to cover fixed costs at your price.",
    category: "pricing", categoryLabel: "Pricing", icon: "ledger",
    note: "Units and revenue", keywords: "fixed variable costs units contribution",
  },
  {
    href: "/tools/expense-organiser",
    name: "Receipt and expense organiser",
    summary: "Record business receipts locally, review GST evidence and export a worksheet.",
    category: "bookkeeping", categoryLabel: "Bookkeeping", icon: "reconciliation",
    note: "Private CSV / JSON", keywords: "expense tracker receipt log bookkeeping GST evidence business use",
  },
  {
    href: "/tools/cash-flow-forecast",
    name: "12-week cash flow forecast",
    summary: "Plan dated receipts and payments, inspect weekly closing cash and export a CSV.",
    category: "cashflow", categoryLabel: "Cash flow", icon: "reconciliation",
    note: "Weekly plan and CSV export", keywords: "12 week dated cash forecast receipts payments worksheet",
  },
  {
    href: "/tools/cash-runway-calculator",
    name: "Cash runway calculator",
    summary: "Estimate months of cash cover at your current monthly net burn.",
    category: "cashflow", categoryLabel: "Cash flow", icon: "reconciliation",
    note: "Cash coverage", keywords: "forecast cash burn liquidity months receipts",
  },
];

export function matchTools(query: string, category: ToolCategory | "all"): PublicTool[] {
  const needle = query.trim().toLocaleLowerCase("en-AU");
  return publicTools.filter((tool) => {
    if (category !== "all" && tool.category !== category) return false;
    if (!needle) return true;
    return [tool.name, tool.summary, tool.categoryLabel, tool.note, tool.keywords]
      .some((text) => text.toLocaleLowerCase("en-AU").includes(needle));
  });
}
