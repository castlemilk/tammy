/* oxlint-disable next/no-html-link-for-pages -- Vinext serves these static same-origin routes. */
import type { Metadata } from "next";
import { pageMetadata } from "../../../lib/site-metadata";
import { LinkArrow } from "../../../components/link-arrow";
import { ToolStructuredData, ToolsBreadcrumb, ToolsShell } from "../../../components/tools-shell";
import { GstCalculator } from "../../../components/gst-calculator";

export const metadata: Metadata = pageMetadata({
  title: "Australian GST Calculator (10%)",
  description:
    "Add 10% GST to a price or extract it from an inclusive amount. See GST and both prices in AUD with Tammy’s free Australian GST calculator.",
  alternates: { canonical: "/tools/gst-calculator" },
});

export default function GstCalculatorPage() {
  return <ToolsShell path="/tools/gst-calculator">
    <ToolsBreadcrumb current="GST calculator" path="/tools/gst-calculator" />
    <header className="tools-page-heading">
      <h1>Australian GST calculator</h1>
      <p>Add 10% GST to a price, or extract the GST included in a total.</p>
    </header>
    <GstCalculator />
    <section className="tools-explain"><h2>How is Australian GST calculated?</h2><p>For a standard taxable supply, GST is 10% of the price excluding GST. Where the price already includes 10% GST, the GST component is one-eleventh of the inclusive total, with rounding to the nearest cent.</p><p>This calculator assumes a fully taxable supply at the standard 10% rate. GST-free, input-taxed, out-of-scope and partly taxable supplies require separate treatment. Read the <a href="https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst" target="_blank" rel="noreferrer">ATO GST guidance</a> when classifying a transaction.</p></section>
    <aside className="tools-related" aria-label="Related tools"><a href="/tools/invoice-generator">Create an invoice <LinkArrow /></a><a href="/guides/gst-inclusive-vs-exclusive">Understand GST-inclusive and GST-exclusive prices <LinkArrow /></a></aside>
    <ToolStructuredData name="Australian GST calculator" description="Add or extract standard Australian 10% GST using integer-cent arithmetic." path="/tools/gst-calculator" />
  </ToolsShell>;
}
