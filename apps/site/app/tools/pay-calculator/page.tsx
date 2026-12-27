/* oxlint-disable next/no-html-link-for-pages -- Vinext serves static same-origin routes. */
import type { Metadata } from "next";
import { LinkArrow } from "../../../components/link-arrow";
import { PayCalculator } from "../../../components/pay-calculator";
import { ToolsBreadcrumb, ToolsShell, ToolStructuredData } from "../../../components/tools-shell";
import { pageMetadata } from "../../../lib/site-metadata";
import { DEFAULT_PAY_YEAR, RATES, RATES_READ_ON, SOURCES } from "../../../lib/tools/pay/rates";

export const metadata: Metadata = pageMetadata({
  title: "Australian Pay Calculator 2026–27",
  description: "Free Australian pay calculator. See your take-home pay, tax withheld, Medicare, study loan, super and likely refund for 2021–22 to 2027–28 on ATO rates.",
  alternates: { canonical: "/tools/pay-calculator" },
});

const brackets = RATES[DEFAULT_PAY_YEAR].resident;
const dollars = (amount: number) => `$${amount.toLocaleString("en-AU")}`;

export default function PayCalculatorPage() {
  return <ToolsShell path="/tools/pay-calculator">
    <ToolsBreadcrumb current="Pay calculator" path="/tools/pay-calculator" />
    <header className="tools-page-heading">
      <h1>Pay calculator</h1>
      <p>What lands in your account, where the rest goes, and what tax time is likely to bring. An estimate, not tax advice.</p>
    </header>
    <PayCalculator />
    <section className="tools-explain" aria-labelledby="pay-explanation">
      <h2 id="pay-explanation">Why are there two tax figures?</h2>
      <p><strong>Tax withheld</strong> is what your employer takes from each pay. They follow the ATO’s pay tables, which look at one pay at a time and round to the dollar.</p>
      <p><strong>Tax for the year</strong> is what you owe once your deductions, offsets and other income are counted. The gap between the two is your refund or your bill. From 2026–27 a $1,000 standard deduction for work expenses is part of that gap for most employees.</p>
      <h2 id="pay-rates">Resident tax rates for <span className="whitespace-nowrap">2026–27</span></h2>
      <table className="pay-table pay-rates">
        <thead><tr><th scope="col">Taxable income</th><th scope="col">Rate on that part</th></tr></thead>
        <tbody>
          <tr><th scope="row">Up to {dollars(brackets[0]![0])}</th><td>Nil</td></tr>
          {brackets.map(([over, rate], index) => {
            const next = brackets[index + 1]?.[0];
            return <tr key={over}><th scope="row">{next ? `${dollars(over + 1)} to ${dollars(next)}` : `Over ${dollars(over)}`}</th><td>{Math.round(rate * 100)}%</td></tr>;
          })}
        </tbody>
      </table>
      <p>The 2% Medicare levy is on top. The lowest rate is set to fall to 14% from 1 July 2027.</p>
      <h2 id="pay-limits">What it leaves out</h2>
      <p>It covers one person’s pay for a whole income year. It doesn’t work out termination or back pay, tax for people under 18, foreign income, zone offsets, or Rent Assistance. Your employer may also use a tax declaration it can’t know about. For 2025–26, study loan amounts follow the pay table in force from 24 September 2025.</p>
      <h2 id="pay-sources">Where the figures come from</h2>
      <p>Every rate was read from these government pages on {RATES_READ_ON}. The pay tables are checked against the ATO’s own published samples.</p>
      <ul className="pay-sources">
        {SOURCES.map((source) => <li key={source.href}><a href={source.href} target="_blank" rel="noopener noreferrer">{source.label}</a><span>{source.covers}</span></li>)}
      </ul>
    </section>
    <aside className="tools-related" aria-label="Related resources">
      <a href="/tools/sole-trader-tax-calculator">Work for yourself? See what to set aside <LinkArrow /></a>
      <a href="/tools/sole-trader-tax-checklist">Get your tax return records ready <LinkArrow /></a>
      <a href="/tools/invoice-generator">Bill for your own work <LinkArrow /></a>
    </aside>
    <ToolStructuredData name="Australian pay calculator" description="Estimate take-home pay, PAYG withholding, Medicare levy, study loan repayments, super and a likely tax refund from Australian pay." path="/tools/pay-calculator" />
  </ToolsShell>;
}
