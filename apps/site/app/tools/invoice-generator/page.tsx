/* oxlint-disable next/no-html-link-for-pages -- Vinext serves these static same-origin routes. */
import type { Metadata } from "next";
import { pageMetadata } from "../../../lib/site-metadata";
import { LinkArrow } from "../../../components/link-arrow";
import { ToolStructuredData, ToolsBreadcrumb, ToolsShell } from "../../../components/tools-shell";
import { InvoiceGenerator } from "../../../components/invoice-generator";

export const metadata: Metadata = pageMetadata({
  title: "Free Australian Invoice Generator (PDF)",
  description:
    "Create a regular invoice or Australian tax invoice with your ABN, itemised GST and payment terms. Download an A4 PDF with no signup or upload.",
  alternates: { canonical: "/tools/invoice-generator" },
});
export default function InvoiceGeneratorPage() {
  return <ToolsShell path="/tools/invoice-generator">
    <ToolsBreadcrumb current="Invoice generator" path="/tools/invoice-generator" />
    <header className="tools-page-heading">
      <h1>Free Australian invoice generator</h1>
      <p>Prepare an invoice or Australian tax invoice, check the totals and download a PDF. No account, and nothing is uploaded.</p>
    </header>
    <InvoiceGenerator />
    <section className="tools-explain">
      <h2>What makes an Australian tax invoice?</h2>
      <p>GST-registered suppliers generally label the document “Tax invoice”, show their business name and ABN, issue date, a description and quantity/price of what was supplied, and the GST payable. For invoices of $1,000 or more, the recipient must also be identifiable. Non-GST-registered businesses should issue an ordinary invoice without claiming GST.</p>
      <p>This tool supports simple taxable and GST-free line items. It does not handle adjustments, discounts, mixed supply allocation, reverse charges or specialised tax treatments. Check your invoice against the <a href="https://business.gov.au/finance/payments-and-invoicing/how-to-invoice" target="_blank" rel="noreferrer">Australian Government invoicing guidance</a> before sending it.</p>
      <p>The PDF uses Tammy’s existing pdfcn-adapted Forme renderer and is created within your browser. Downloading it does not issue an invoice in the Tammy desktop app, post accounting entries or send anything to your customer.</p>
    </section>
    <aside className="tools-related" aria-label="Related calculators">
      <a href="/guides/australian-tax-invoice-checklist">Check Australian tax invoice requirements <LinkArrow /></a>
      <a href="/tools/gst-calculator">Calculate GST <LinkArrow /></a>
      <a href="/tools/invoice-due-date-calculator">Work out payment terms <LinkArrow /></a>
    </aside>
    <ToolStructuredData name="Australian invoice generator" description="Create an A4 invoice PDF locally in your browser with ABN and GST fields." path="/tools/invoice-generator" />
  </ToolsShell>;
}
