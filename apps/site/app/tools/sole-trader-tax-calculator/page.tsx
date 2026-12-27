/* oxlint-disable next/no-html-link-for-pages -- Vinext serves static same-origin routes. */
import type { Metadata } from "next";
import { LinkArrow } from "../../../components/link-arrow";
import { SoleTraderTaxCalculator } from "../../../components/sole-trader-tax-calculator";
import { ToolsBreadcrumb, ToolsShell, ToolStructuredData } from "../../../components/tools-shell";
import { pageMetadata } from "../../../lib/site-metadata";
import { SOLE_TRADER_RATES_READ_ON, SOLE_TRADER_SOURCES } from "../../../lib/tools/sole-trader/rates";

const path = "/tools/sole-trader-tax-calculator";
export const metadata: Metadata = pageMetadata({
  title: "Sole Trader Tax Calculator 2026–27",
  description: "Free Australian sole trader tax calculator. See what to set aside from every payment for income tax, Medicare and GST, and when each amount falls due.",
  alternates: { canonical: "/tools/sole-trader-tax-calculator" },
});

export default function SoleTraderTaxCalculatorPage() {
  return <ToolsShell path={path}>
    <ToolsBreadcrumb current="Sole trader tax calculator" path={path} />
    <header className="tools-page-heading">
      <h1>Sole trader tax calculator</h1>
      <p>What to put away from every payment for tax and GST, and when it falls due. An estimate, not tax advice.</p>
    </header>
    <SoleTraderTaxCalculator />
    <section className="tools-explain" aria-labelledby="sole-explanation">
      <h2 id="sole-explanation">Why set aside a share of every payment?</h2>
      <p>Nobody takes tax out of what your customers pay you. Two bills build up instead. <strong>GST</strong> is 1/11th of most sales once you’re registered, less the GST in your costs. <strong>Income tax</strong> is worked out once a year on your profit, together with any wage and other income, because a sole trader has one tax return.</p>
      <p>The percentage is both of those over everything customers pay you, rounded up. Put it in a separate account as each payment arrives, and pay the ATO from there.</p>
      <h2 id="sole-instalments">Your second year can cost more than your first</h2>
      <p>In your first year there’s usually nothing but GST to pay until you lodge a return. After that the ATO may put you on PAYG instalments, so last year’s bill and this year’s first instalments can arrive close together. If the instalments look wrong for the year you’re having, you can vary them.</p>
      <h2 id="sole-limits">What it leaves out</h2>
      <p>It’s for one Australian resident, for a whole income year. It doesn’t cover companies, partnerships or trusts, employees’ super and tax, payroll tax, income averaging for farmers and artists, foreign income, or the Medicare levy exemptions. It treats sales and costs as falling in the year you enter them, whether you report GST on a cash or non-cash basis. It can’t tell you whether a cost is deductible.</p>
      <h2 id="sole-sources">Where the figures come from</h2>
      <p>Every rate and rule was read from these government pages on {SOLE_TRADER_RATES_READ_ON}. The pay tables behind the wage estimate are the ones in the <a href="/tools/pay-calculator">pay calculator</a>.</p>
      <ul className="pay-sources">
        {SOLE_TRADER_SOURCES.map((source) => <li key={source.href}><a href={source.href} target="_blank" rel="noopener noreferrer">{source.label}</a><span>{source.covers}</span></li>)}
      </ul>
    </section>
    <aside className="tools-related" aria-label="Related resources">
      <a href="/tools/bas-workpaper">Work out G1, 1A and 1B for your BAS <LinkArrow /></a>
      <a href="/tools/gst-calculator">Take GST out of one price <LinkArrow /></a>
      <a href="/tools/sole-trader-tax-checklist">Get your tax return records ready <LinkArrow /></a>
    </aside>
    <ToolStructuredData name="Australian sole trader tax calculator" description="Estimate the share of every payment a sole trader should set aside for income tax, Medicare levy, study loan and GST, with activity statement and tax bill due dates." path={path} />
  </ToolsShell>;
}
