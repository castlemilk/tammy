"use client";
/* oxlint-disable next/no-html-link-for-pages -- Vinext serves static same-origin routes. */
import { useMemo, useState } from "react";
import { australianShortDate } from "../lib/tools/calculations";
import { money } from "../lib/tools/calculator-form";
import { RATES } from "../lib/tools/pay/rates";
import { calculateSoleTrader, type SoleTraderResult } from "../lib/tools/sole-trader/calculate";
import { dueDates, type GstCycle } from "../lib/tools/sole-trader/due-dates";
import {
  changePeriod, DEFAULT_SOLE_TRADER_FORM, eachDollarIn, keptFromNextThousand, putAway, readSoleTraderForm, savedBySuper, soleTraderCsv, soleTraderFromLink,
  soleTraderLink, taxSteps, type SalesPer, type SoleTraderForm,
} from "../lib/tools/sole-trader/form";
import { CAR_KILOMETRES, GST_REGISTER_WITHIN_DAYS, GST_THRESHOLD, INSTALMENT_UPLIFT, SET_RATES, SOLE_TRADER_YEARS } from "../lib/tools/sole-trader/rates";
import { AnswerDock, Choice, DollarBar, KeepACopy, KeyPad, listed, Signs, Switch, TaxLadder, TextField, useFiguresInLink, type FormTools, type PadKey } from "./calculator-parts";

type SoleTools = FormTools<SoleTraderForm>;
const PER_OPTIONS = [["year", "a year"], ["quarter", "a quarter"], ["month", "a month"], ["week", "a week"]] as const;
const yearLabel = (year: string) => year.replace("-", "–");
/** Whole dollars, for figures that are only ever a guide. */
const about = (cents: number) => money(Math.round(cents / 100) * 100);
const minus = (cents: number) => money(cents).replace("-", "−");
const cents = (rate: number) => `${Math.round(rate * 100)}c`;

function GstNotice({ result }: { readonly result: SoleTraderResult }) {
  const { gst, input } = result;
  const threshold = money(GST_THRESHOLD * 100);
  if (input.gstRegistered) return null;
  if (gst.mustRegister)
    return <p className="tools-notice" data-tone="warning">These sales reach the {threshold} GST threshold. You have {GST_REGISTER_WITHIN_DAYS} days to register once your sales get there, and from then on 1/11th of most sales is GST. <a href="/blog/when-to-register-for-gst-australia">When to register</a></p>;
  return <p className="tools-help">You’re {money(gst.toThreshold)} a year below the {threshold} GST threshold. Taxi and ride-share drivers register from their first fare.</p>;
}

function Main({ tools, result }: { readonly tools: SoleTools; readonly result: SoleTraderResult }) {
  const { form } = tools;
  const mistakes = Object.keys(tools.errors).length;
  return <section className="pay-main" aria-label="Your business">
    <div className="pay-amount">
      <TextField tools={tools} name="sales" label="Customers pay you" unit="$" />
      <Choice tools={tools} name="salesPer" label="Customers pay you: how often" options={PER_OPTIONS} hideLabel choose={(per) => changePeriod(form, "sales", per as SalesPer)} />
    </div>
    <div className="pay-amount sole-costs">
      <TextField tools={tools} name="costs" label="Business costs" unit="$" />
      <Choice tools={tools} name="costsPer" label="Business costs: how often" options={PER_OPTIONS} hideLabel choose={(per) => changePeriod(form, "costs", per as SalesPer)} />
    </div>
    <p className="tools-help sole-under">Only the business share. Leave out money you take for yourself, tax and your own super. Tools and equipment under $20,000 each {form.gst ? "without GST" : "with GST"} can usually go in full, in the year you start using them.</p>
    {(form.salesPer === "week" || form.costsPer === "week") && <TextField tools={tools} name="weeks" label="Weeks you work in a year" />}
    <div className="pay-switches">
      <Switch tools={tools} name="gst" label="Registered for GST" />
      {form.gst && <Switch tools={tools} name="includesGst" label="Amounts include GST" />}
      <Switch tools={tools} name="loan" label="Study loan" />
    </div>
    <GstNotice result={result} />
    <div className="pay-pair pay-pair-even">
      <Choice tools={tools} name="year" label="Income year" options={SOLE_TRADER_YEARS.toReversed().map((year) => [year, yearLabel(year)])} />
      {form.gst && <Choice tools={tools} name="gstCycle" label="You report GST" options={[["quarter", "Every quarter"], ["month", "Every month"], ["year", "Once a year"]]} />}
    </div>
    {form.year === "2027-28" && <p className="tools-help">2027–28 is an early look. Its 14% rate and tax offset are law, but the thresholds that move each year are still the 2026–27 ones.</p>}
    {mistakes > 0 && <p className="tools-notice" data-tone="danger" role="alert">{mistakes === 1 ? "One entry needs fixing." : `${mistakes} entries need fixing.`} The answer isn’t right until then.</p>}
  </section>;
}

/** The key pad: what only some sole traders have, most common first. */
function soleKeys(tools: SoleTools, result: SoleTraderResult, instalment: number): readonly PadKey[] {
  const { form, set } = tools;
  const { input, tax, loss } = result;
  const rates = SET_RATES[input.year];
  const year = RATES[input.year];
  const saved = savedBySuper(input, result);
  /** Puts a key's own fields back the way they start. */
  const clear = (...names: readonly (keyof SoleTraderForm)[]) => () => set(Object.fromEntries(names.map((name) => [name, DEFAULT_SOLE_TRADER_FORM[name]])));
  const instead = <p className="tools-help">Use this in place of your real running costs, not as well as them. {rates.heldOver}</p>;
  const gstFree: PadKey = {
    id: "no-gst", title: "Some without GST", state: listed(input.salesWithoutGstCents > 0 && `${money(input.salesWithoutGstCents)} sales`, input.costsWithoutGstCents > 0 && `${money(input.costsWithoutGstCents)} costs`),
    clear: clear("salesNoGst", "costsNoGst"),
    body: <>
      <TextField tools={tools} name="salesNoGst" label="Part of your sales with no GST (a year)" unit="$" help="GST-free sales, such as most basic food, some health services and exports." />
      <TextField tools={tools} name="costsNoGst" label="Part of your costs with no GST (a year)" unit="$" help="Wages, bank fees, and anything from a supplier who isn’t registered." />
    </>,
  };
  return [
    {
      id: "wage", title: "A wage as well", state: input.wageCents > 0 ? money(input.wageCents) : "", clear: clear("wage", "wageTax", "work"),
      body: <>
        <TextField tools={tools} name="wage" label="Wage before tax (a year)" unit="$" help="Your profit is taxed on top of it, so it pushes up the rate on your business." />
        <TextField tools={tools} name="wageTax" label="Tax taken from that wage" unit="$"
          help={input.wageCents > 0 && input.wageWithheldCents === null ? `Leave this empty to use ${about(tax.wageWithheld)}, from the ATO’s pay tables.` : "It’s on your income statement in myGov."} />
        <TextField tools={tools} name="work" label="Work expenses for that job" unit="$"
          help={year.standardDeduction > 0 ? "Employees get $1,000 without receipts from 2026–27. Enter yours only if they come to more. It doesn’t cover business income." : undefined} />
      </>,
    },
    {
      id: "car", title: "Car kilometres", state: result.carClaim > 0 ? `${money(result.carClaim)} claim` : "", clear: clear("kilometres"),
      body: <>
        <TextField tools={tools} name="kilometres" label="Business kilometres" help={input.kilometres > CAR_KILOMETRES
          ? `Counted up to ${CAR_KILOMETRES.toLocaleString("en-AU")}. Beyond that you’d need a logbook.` : `${cents(rates.kilometre)} each, up to ${CAR_KILOMETRES.toLocaleString("en-AU")} a car.`} />
        {instead}
      </>,
    },
    {
      id: "home", title: "Work from home", state: result.homeClaim > 0 ? `${money(result.homeClaim)} claim` : "", clear: clear("homeHours"),
      body: <>
        <TextField tools={tools} name="homeHours" label="Hours at home" help={`${cents(rates.homeHour)} each, for power, internet, phone and stationery.`} />
        {instead}
      </>,
    },
    ...(form.gst ? [gstFree] : []),
    {
      id: "paid", title: "Tax already paid", state: listed(instalment > 0 && `${money(instalment)} a quarter`, input.takenByClientsCents > 0 && `${money(input.takenByClientsCents)} by clients`), clear: clear("instalment", "taken"),
      body: <>
        <TextField tools={tools} name="instalment" label="PAYG instalment each quarter" unit="$" help="On your activity statement or instalment notice. It comes off the bill at the end of the year." />
        <TextField tools={tools} name="taken" label="Tax clients took from your payments (a year)" unit="$" help="Labour hire firms and some clients hold tax back before they pay you." />
      </>,
    },
    {
      id: "super", title: "Your own super", state: input.superCents > 0 ? money(input.superCents) : "", clear: clear("super"),
      body: <TextField tools={tools} name="super" label="Your own super, claimed as a deduction" unit="$" help={saved > 0
        ? `Takes ${about(saved)} off your tax. Your fund takes 15% on the way in${tax.superOverCap > 0 ? `, and this is ${money(tax.superOverCap)} over the ${money(tax.superCap)} cap` : ""}.`
        : `Nobody pays it for you. The cap is ${money(tax.superCap)}${input.wageCents > 0 ? ", shared with your employer’s super" : ""}, and your fund has to confirm your claim before you lodge.`} />,
    },
    {
      id: "income", title: "Other income", state: input.otherIncomeCents > 0 ? money(input.otherIncomeCents) : "", clear: clear("other"),
      body: <TextField tools={tools} name="other" label="Other income (a year)" unit="$" help="Interest, dividends, net rent and net capital gains." />,
    },
    {
      id: "deductions", title: "Other deductions", state: input.otherDeductionsCents > 0 ? money(input.otherDeductionsCents) : "", clear: clear("deductions"),
      body: <TextField tools={tools} name="deductions" label="Other deductions (a year)" unit="$" help="Donations, income protection and your tax agent’s fee for your own return." />,
    },
    {
      id: "losses", title: "Business losses", state: listed(input.pastLossesCents > 0 && `${money(input.pastLossesCents)} earlier`, form.lossTest && "Test met"), clear: clear("pastLosses", "lossTest"),
      body: <>
        <TextField tools={tools} name="pastLosses" label="Losses carried forward from earlier years" unit="$" help="Used against this year’s profit from the same business." />
        <Switch tools={tools} name="lossTest" label="My business meets another of the ATO’s loss tests" help="A loss reduces tax on your other income if sales are $20,000 or more. It also can if you made a profit in 3 of the last 5 years, or use $500,000 of property or $100,000 of other assets." />
        {loss.made > loss.used && <p className="tools-help">{money(loss.made - loss.used)} of this year’s loss carries forward.</p>}
      </>,
    },
    {
      id: "contracting", title: "Contracting rules", state: form.psi ? "They apply" : "", clear: clear("psi"),
      body: <Switch tools={tools} name="psi" label="The personal services income rules apply to me" help="They can when a contract pays mostly for your own work. You lose the small business offset, and can’t claim rent or mortgage interest on your home." />,
    },
    {
      id: "medicare", title: "Medicare and age", state: listed(!form.cover && "No hospital cover", form.senior && "Seniors offset"), clear: clear("cover", "senior"),
      body: <>
        <Switch tools={tools} name="cover" label="I have private hospital cover all year"
          help={tax.surchargeWithoutCover > 0 ? `${form.cover ? "Without it you’d pay" : "Without it you pay"} a ${money(tax.surchargeWithoutCover)} Medicare levy surcharge.` : undefined} />
        <Switch tools={tools} name="senior" label="I’m of Age Pension age and qualify for the seniors offset" />
      </>,
    },
    {
      id: "family", title: "Partner and children", state: listed(form.partner && "Partner", input.children > 0 && (input.children === 1 ? "1 child" : `${input.children} children`)), clear: clear("partner", "partnerIncome", "children"),
      body: <>
        <Switch tools={tools} name="partner" label="I have a partner" />
        {form.partner && <TextField tools={tools} name="partnerIncome" label="Partner’s taxable income" unit="$" />}
        <TextField tools={tools} name="children" label="Dependent children" />
      </>,
    },
  ];
}

function setAsideWords(result: SoleTraderResult): string {
  const { setAside, tax, gst } = result;
  if (setAside > 0) return `${about(setAside)} over the year, or about ${about(setAside / 12)} a month.`;
  if (tax.bill < 0) return `Nothing to put away. Tax time looks like a refund of ${about(-tax.bill)}.`;
  return gst.net < 0 ? "Nothing to put away. Your GST credits cover it." : "Nothing to put away on these figures.";
}

function Display({ tools, keys, result, payment }: { readonly tools: SoleTools; readonly keys: readonly PadKey[]; readonly result: SoleTraderResult; readonly payment: number }) {
  const { tax, gst, input } = result;
  const away = putAway(payment, result.percent);
  const next = keptFromNextThousand(input, result);
  const billed = Math.max(0, tax.bill);
  return <section className="pay-display" id="sole-result" aria-labelledby="sole-result-heading">
    <Signs always={[yearLabel(input.year), input.gstRegistered ? "GST" : "No GST", input.studyLoan && "Study loan"]} keys={keys} />
    <div className="pay-answer">
      <h2 id="sole-result-heading">Set aside from every payment</h2>
      <p className="pay-answer-figure">{result.percent}%</p>
      <p className="pay-answer-change">{setAsideWords(result)}</p>
    </div>
    <div className="sole-paid">
      <TextField tools={tools} name="payment" label="Just been paid?" unit="$" />
      <p><span>Put away</span><strong>{money(away)}</strong><span>{money(payment - away)} is left for costs and you</span></p>
    </div>
    <dl className="tools-result-list pay-lines">
      {input.gstRegistered && <div><dt>GST to pay</dt><dd>{minus(gst.net)}</dd></div>}
      <div><dt>{tax.wageWithheld + input.takenByClientsCents > 0 ? "Tax still to pay" : tax.loan > 0 ? "Tax, Medicare and study loan" : "Income tax and Medicare"}</dt><dd>{money(billed)}</dd></div>
      <div className="pay-lines-year"><dt>Yours after costs and tax</dt><dd>{minus(result.kept)}</dd></div>
    </dl>
    <DollarBar title="Where each dollar goes" parts={eachDollarIn(result)} />
    <p className="pay-next">Of the next $1,000 a customer pays you, you keep <strong>{about(Math.max(0, next))}</strong>.</p>
  </section>;
}

function DueDates({ result, cycle, instalment }: { readonly result: SoleTraderResult; readonly cycle: GstCycle; readonly instalment: number }) {
  const { input } = result;
  const dues = dueDates(result, cycle, instalment);
  const split = input.gstRegistered && instalment > 0;
  return <section className="pay-sheet" aria-labelledby="sole-due-heading">
    <header className="pay-sheet-head"><h2 className="tools-panel-title" id="sole-due-heading">When it falls due</h2>
      <p>If your sales and costs are even through the year.</p></header>
    <table className="pay-table pay-each sole-dues">
      <caption className="sr-only">What you pay the ATO, and when, in Australian dollars</caption>
      <thead><tr><th scope="col">Due</th><th scope="col" data-shown="">For</th>{split && <><th scope="col">GST</th><th scope="col">Instalment</th></>}<th scope="col" data-shown="">To pay</th></tr></thead>
      <tbody>{dues.map((due) => <tr key={due.id} data-kind={due.id === "return" ? "total" : undefined}>
        <th scope="row">{due.date ? <time dateTime={due.date}>{australianShortDate(due.date)}</time> : due.when}</th>
        <td data-shown=""><span>{due.label}</span><small>{due.covers}</small></td>
        {split && <><td>{due.gst === 0 ? "None" : minus(due.gst)}</td><td>{due.instalment === 0 ? "None" : money(due.instalment)}</td></>}
        <td data-shown="">{due.total < 0 ? `${money(-due.total)} back` : money(due.total)}</td>
      </tr>)}</tbody>
    </table>
    <p className="tools-help">Activity statements that fall on a weekend move to the next weekday. You may get two more weeks if you lodge a quarterly one online, and later dates through a tax or BAS agent. The tax bill date is for people who lodge their own return by 31 October.</p>
    {instalment === 0 && result.nextInstalment > 0 && <p className="tools-notice sole-next"><strong>Expect to pay sooner next year.</strong> After a return like this the ATO usually asks for PAYG instalments, about {about(result.nextInstalment)} a quarter before its yearly uplift ({INSTALMENT_UPLIFT.percent}% for {INSTALMENT_UPLIFT.year}). The first one can land close to this bill.</p>}
  </section>;
}

function TaxTime({ result }: { readonly result: SoleTraderResult }) {
  const { tax, input } = result;
  const year = RATES[input.year];
  return <section className="pay-sheet" aria-labelledby="sole-tax-heading">
    <header className="pay-sheet-head"><h2 className="tools-panel-title" id="sole-tax-heading">How the tax works out</h2>
      <p>One return for the whole {yearLabel(input.year)} year, business and all.</p></header>
    <div className="pay-tax">
      <dl className="pay-steps">
        {taxSteps(result).map((step) => <div key={step.id} data-kind={step.kind}><dt>{step.label}</dt><dd>{minus(step.cents)}</dd></div>)}
        <div data-kind="answer"><dt>{tax.bill >= 0 ? "Still to pay" : "Likely refund"}</dt><dd>{money(Math.abs(tax.bill))}</dd></div>
      </dl>
      <TaxLadder brackets={year.resident} taxable={tax.taxable / 100} />
    </div>
    {year.heldOver && input.year !== "2027-28" && <p className="tools-help">{year.heldOver}</p>}
    {tax.division293 > 0 && <p className="tools-help">You’d also get a separate Division 293 bill of {money(tax.division293)} for tax on super. You can pay it from your super.</p>}
  </section>;
}

export function SoleTraderTaxCalculator() {
  const [form, setForm] = useState<SoleTraderForm>(DEFAULT_SOLE_TRADER_FORM);
  useFiguresInLink(soleTraderFromLink, setForm);
  const { input, errors, instalmentCents, paymentCents } = useMemo(() => readSoleTraderForm(form), [form]);
  const result = useMemo(() => calculateSoleTrader(input), [input]);
  const tools: SoleTools = { prefix: "sole", form, errors, set: (patch) => setForm((current) => ({ ...current, ...patch })) };
  const keys = soleKeys(tools, result, instalmentCents);
  return <div className="pay sole">
    <p className="pay-print">{money(result.received)} from customers, {yearLabel(form.year)} income year. An estimate from tammy.tax, not tax advice.</p>
    <div className="pay-bench">
      <Main tools={tools} result={result} />
      <Display tools={tools} keys={keys} result={result} payment={paymentCents} />
      <KeyPad title="Anything else?" keys={keys} startAgain={() => setForm(DEFAULT_SOLE_TRADER_FORM)} />
    </div>
    <AnswerDock id="sole-result" label="Set aside from every payment" value={`${result.percent}%`} />
    <output className="sr-only" aria-live="polite">Set aside {result.percent}% of every payment. {setAsideWords(result)}</output>
    <div className="pay-tape">
    <DueDates result={result} cycle={form.gstCycle} instalment={instalmentCents} />
    <TaxTime result={result} />
    <KeepACopy id="sole" link={() => soleTraderLink(form)} csv={() => soleTraderCsv(form, result, instalmentCents)} filename={`tammy-sole-trader-${form.year}.csv`} />
    </div>
  </div>;
}
