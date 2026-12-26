/* oxlint-disable next/no-html-link-for-pages -- Vinext serves same-origin static routes. */
import type { Metadata } from "next";
import { pageMetadata } from "../../../lib/site-metadata";
import { LinkArrow } from "../../../components/link-arrow";
import { QuoteGenerator } from "../../../components/quote-generator";
import { ToolStructuredData, ToolsBreadcrumb, ToolsShell } from "../../../components/tools-shell";

export const metadata: Metadata = pageMetadata({
  title: "Free Australian Quote Generator (PDF)",
  description:
    "Create an itemised Australian business quote, set GST treatment and a validity date, and download a PDF. Free to use without signup or upload.",
  alternates: { canonical: "/tools/quote-generator" },
});

export default function QuoteGeneratorPage() {
  return <ToolsShell path="/tools/quote-generator">
    <ToolsBreadcrumb current="Quote generator" path="/tools/quote-generator" />
    <header className="tools-page-heading">
      <h1>Free Australian quote generator</h1>
      <p>Set out the work, GST treatment and validity date, then download a PDF. No account, and nothing is uploaded.</p>
    </header>
    <QuoteGenerator />
    <section className="tools-explain" aria-labelledby="quote-explain">
      <h2 id="quote-explain">Quote first, invoice later.</h2>
      <p>A quote communicates a proposed price, scope and validity period. It is not an issued tax invoice or evidence that a customer has accepted the work. Use explicit assumptions and confirm the terms directly with your customer.</p>
      <p>For a business registered for GST, this tool can include standard taxable and GST-free quoted lines. Non-GST-registered businesses should not charge GST. The totals use the same validated integer-cent arithmetic as Tammy&apos;s invoice model, but printing a quote does not post sales, GST or receivables.</p>
      <p>Download your quote as a PDF from the browser, use Print as a fallback, or explicitly export a draft JSON file that you can reopen later. Draft files contain the details you entered and are not encrypted. To reuse a completed draft, choose “Start from a quote” in the invoice generator and review the JSON file before copying its details. This does not issue an invoice or post an accounting entry.</p>
      <p>See <a href="https://business.gov.au/finance/payments-and-invoicing/how-to-invoice" rel="noopener noreferrer" target="_blank">Australian Government invoicing guidance</a> before turning accepted work into an invoice.</p>
    </section>
    <aside className="tools-related" aria-label="Related resources">
      <a href="/tools/invoice-generator">Create an invoice <LinkArrow /></a>
      <a href="/tools/gst-calculator">Calculate GST <LinkArrow /></a>
    </aside>
    <ToolStructuredData name="Australian quote generator" description="Prepare an estimate with itemised GST and print or save it as a PDF without uploading data." path="/tools/quote-generator" />
  </ToolsShell>;
}
