"use client";
/* oxlint-disable next/no-html-link-for-pages -- Vinext serves static same-origin routes. */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { calculatePay, type PayCycle, type PayResult } from "../lib/tools/pay/calculate";
import {
  changeKind, changePer, DEFAULT_FORM, eachDollar, formFromLink, formToLink, keptFromNextThousand, MAX_OVERTIME, money, NEW_OVERTIME, payKind, payName,
  paysSoFar, payslipRows, payToCsv, raiseForm, readForm, taxTimeRows,
  type ChoiceKey, type OvertimeRow, type PayForm, type PayKind, type Per, type TextKey,
} from "../lib/tools/pay/form";
import { PAY_YEARS, RATES } from "../lib/tools/pay/rates";
import { AnswerDock, Choice, DollarBar, KeepACopy, KeyPad, listed, Signs, Switch, TaxLadder, TextField, useFiguresInLink, type FormTools, type PadKey } from "./calculator-parts";
import { SegmentedControl } from "./gamma/segmented-control";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select } from "./ui/select";

type PayTools = FormTools<PayForm>;
const yearLabel = (year: string) => year.replace("-", "–");
const CYCLE_OPTIONS = [{ value: "week", label: "Weekly" }, { value: "fortnight", label: "Fortnightly" }, { value: "month", label: "Monthly" }];
const CYCLE_NAMES: Record<PayCycle, string> = { week: "week", fortnight: "fortnight", month: "month" };
const PER_OPTIONS: readonly (readonly [string, string])[] = [["year", "a year"], ["month", "a month"], ["fortnight", "a fortnight"], ["week", "a week"], ["day", "a day"], ["hour", "an hour"]];
const KIND_OPTIONS = [{ value: "salary", label: "Salary" }, { value: "part", label: "Part time" }, { value: "hour", label: "Hourly" }, { value: "day", label: "Daily" }];
const STATUS_SIGNS: Record<PayForm["status"], string> = { resident: "Resident", "second-job": "Second job", foreign: "Foreign resident", "working-holiday": "Working holiday", "no-tfn": "No tax file number" };
const REGULAR = PER_OPTIONS.slice(0, 4);
const WITH_PERCENT = [...REGULAR, ["percent", "% of base pay"]] as const;

/** An amount beside how often it's paid. */
function Regular({ tools, name, per, label, percent = false, help }: {
  readonly tools: PayTools; readonly name: TextKey; readonly per: ChoiceKey; readonly label: string; readonly percent?: boolean; readonly help?: ReactNode;
}) {
  return <div className="pay-pair">
    <TextField tools={tools} name={name} label={label} unit={tools.form[per] === "percent" ? undefined : "$"} help={help} />
    <Choice tools={tools} name={per} label={`${label}: how often`} options={percent ? WITH_PERCENT : REGULAR} hideLabel />
  </div>;
}

function OvertimeLines({ tools }: { readonly tools: PayTools }) {
  const { form, set, errors } = tools;
  const update = (at: number, patch: Partial<OvertimeRow>) => set({ overtime: form.overtime.map((row, index) => (index === at ? { ...row, ...patch } : row)) });
  return <>
    {form.overtime.map((row, index) => {
      const id = `pay-overtime-${index}`;
      const error = errors[`overtime-${index}`];
      return <fieldset className="pay-overtime" key={id} aria-describedby={error ? `${id}-error` : undefined}>
        <legend>Overtime {index + 1}</legend>
        <div className="pay-pair">
          <div className="tools-field pay-field"><Label htmlFor={`${id}-hours`}>Hours</Label>
            <Input id={`${id}-hours`} inputMode="decimal" autoComplete="off" value={row.hours} onChange={(event) => update(index, { hours: event.target.value })} /></div>
          <div className="tools-field pay-field"><Label htmlFor={`${id}-per`}>Worked</Label>
            <Select id={`${id}-per`} value={row.per} onChange={(event) => update(index, { per: event.target.value as Per })}>
              {REGULAR.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</Select></div>
        </div>
        <div className="pay-pair">
          <div className="tools-field pay-field"><Label htmlFor={`${id}-kind`}>Paid at</Label>
            <Select id={`${id}-kind`} value={row.kind} onChange={(event) => update(index, { kind: event.target.value as OvertimeRow["kind"] })}>
              <option value="1">Ordinary rate</option><option value="1.5">Time and a half</option><option value="2">Double time</option>
              <option value="2.5">Double time and a half</option><option value="rate">A set hourly rate</option></Select></div>
          {row.kind === "rate"
            ? <div className="tools-field pay-field"><Label htmlFor={`${id}-rate`}>Hourly rate</Label>
              <span className="pay-affix" data-unit="$"><span aria-hidden="true">$</span><Input id={`${id}-rate`} inputMode="decimal" autoComplete="off" value={row.rate} onChange={(event) => update(index, { rate: event.target.value })} /></span></div>
            : row.per !== "year" && <div className="tools-field pay-field"><Label htmlFor={`${id}-weeks`}>Weeks a year</Label>
              <Input id={`${id}-weeks`} inputMode="decimal" autoComplete="off" placeholder="All" value={row.weeks} onChange={(event) => update(index, { weeks: event.target.value })} /></div>}
        </div>
        <div className="pay-overtime-foot">
          <Label htmlFor={`${id}-super`}><Checkbox id={`${id}-super`} checked={row.paysSuper} onChange={(event) => update(index, { paysSuper: event.target.checked })} />Employer pays super on it</Label>
          <Button variant="ghost" size="sm" aria-label={`Remove overtime ${index + 1}`} onClick={() => set({ overtime: form.overtime.filter((_, at) => at !== index) })}>Remove</Button>
        </div>
        {error && <p className="tools-error" id={`${id}-error`}>{error}</p>}
      </fieldset>;
    })}
    <Button variant="outline" className="pay-add" disabled={form.overtime.length >= MAX_OVERTIME} onClick={() => set({ overtime: [...form.overtime, NEW_OVERTIME] })}>Add overtime</Button>
  </>;
}

const children = (count: number) => (count === 1 ? "1 child" : `${count} children`);

/** The key pad: what most people never need, most used first. */
function payKeys(tools: PayTools, result: PayResult): readonly PadKey[] {
  const { form, set } = tools;
  const { input } = result;
  const family = input.under5 + input.from5 + input.from13;
  const allowances = input.allowanceTaxableCents + input.allowanceTaxFreeCents;
  const { overCap, capLeft, cap } = result.super;
  /** Puts a key's own fields back the way they start. */
  const clear = (...names: readonly (keyof PayForm)[]) => () => set(Object.fromEntries(names.map((name) => [name, DEFAULT_FORM[name]])));
  return [
    {
      id: "overtime", title: "Overtime", state: result.overtimePay > 0 ? `${money(result.overtimePay)} a year` : "",
      open: () => { if (form.overtime.length === 0) set({ overtime: [NEW_OVERTIME] }); }, clear: clear("overtime"),
      body: <OvertimeLines tools={tools} />,
    },
    {
      id: "bonus", title: "Bonus or commission", state: result.bonusPay > 0 ? money(result.bonusPay) : "", clear: clear("bonus", "bonusPer", "bonusSuper", "bonusToSuper"),
      body: <>
        <Regular tools={tools} name="bonus" per="bonusPer" label="Bonus or commission" percent />
        {input.bonusCents > 0 && <>
          <Switch tools={tools} name="bonusSuper" label="The bonus includes super" />
          <Switch tools={tools} name="bonusToSuper" label="Put the whole bonus into super" />
        </>}
      </>,
    },
    {
      id: "allowances", title: "Allowances", state: allowances > 0 ? money(allowances) : "", clear: clear("allowance", "allowancePer", "allowanceSuper", "taxFree", "taxFreePer"),
      body: <>
        <Regular tools={tools} name="allowance" per="allowancePer" label="Taxed allowances" />
        <Regular tools={tools} name="taxFree" per="taxFreePer" label="Tax-free allowances or refunds" />
        {allowances > 0 && <Switch tools={tools} name="allowanceSuper" label="Employer pays super on allowances" />}
      </>,
    },
    {
      id: "super", title: "Extra super", state: listed(result.super.sacrificed > 0 && `${money(result.super.sacrificed)} before tax`, input.superAfterTaxCents > 0 && `${money(input.superAfterTaxCents)} after tax`),
      clear: clear("sacrifice", "sacrificePer", "afterTax", "afterTaxPer", "unusedCap", "spouseSuper"),
      body: <>
        <Regular tools={tools} name="sacrifice" per="sacrificePer" label="Salary sacrifice into super" percent
          help={overCap > 0 ? `This goes ${money(overCap)} over your ${money(cap)} cap. The extra is taxed as pay, with 15% credited.` : `${money(capLeft)} of your ${money(cap)} before-tax cap is left this year.`} />
        {capLeft > 0 && <Button variant="outline" className="pay-add" onClick={() => set({ sacrificePer: "year", sacrifice: money(input.superSacrificeCents + Math.round((result.basePay * input.superSacrificePercent) / 100) + capLeft).replace("$", "") })}>Use the rest of the cap</Button>}
        <Regular tools={tools} name="afterTax" per="afterTaxPer" label="After-tax contributions" help="Not claimed as a deduction. Low and middle incomes may get a government co-contribution." />
        <TextField tools={tools} name="unusedCap" label="Unused cap from earlier years" unit="$" help="Up to five years’ worth, if your super was under $500,000 last 30 June. It’s in myGov." />
        {form.partner && <TextField tools={tools} name="spouseSuper" label="Paid into your partner’s super (a year)" unit="$" />}
      </>,
    },
    {
      id: "packaging", title: "Salary packaging", clear: clear("employer", "packaged", "packagedPer", "other", "otherPer", "reportable"),
      state: listed(input.packagedCents > 0 && `${money(input.packagedCents)} living costs`, input.otherSacrificeCents > 0 && `${money(input.otherSacrificeCents)} other`, input.reportableCents > 0 && `${money(input.reportableCents)} reportable`),
      body: <>
        <Choice tools={tools} name="employer" label="Your employer" options={[["none", "An ordinary employer"], ["hospital", "A public hospital or ambulance service"], ["charity", "A charity or public benevolent institution"]]} />
        {form.employer !== "none" && <Regular tools={tools} name="packaged" per="packagedPer" label="Living costs you package"
          help={result.packaging.overLimit > 0 ? `That’s ${money(result.packaging.overLimit)} over the tax-free limit of ${money(result.packaging.limit)}. Your employer would owe fringe benefits tax on it.` : `Tax free up to ${money(result.packaging.limit)} in a fringe benefits year.`} />}
        <Regular tools={tools} name="other" per="otherPer" label="Other pay you give up before tax" />
        <TextField tools={tools} name="reportable" label="Other reportable fringe benefits" unit="$" help="The amount on your income statement. It isn’t taxed, but it counts for study loans, the surcharge and family payments." />
      </>,
    },
    {
      id: "car", title: "Novated car lease", state: input.carCostCents > 0 ? `${money(input.carCostCents)} a year` : "", clear: clear("carCost", "carValue", "electric"),
      body: <>
        <div className="pay-pair pay-pair-even">
          <TextField tools={tools} name="carCost" label="Lease cost (a year)" unit="$" />
          <TextField tools={tools} name="carValue" label="Car price, with GST" unit="$" />
        </div>
        <Switch tools={tools} name="electric" label="It’s fully electric or hydrogen" help="Plug-in hybrids don’t count from April 2025." />
        {input.carCostCents > 0 && <p className="tools-help">{result.packaging.carExempt
          ? "Free of fringe benefits tax, so all of it comes out before tax. Its value still counts for study loans and family payments."
          : `${money(result.packaging.carAfterTax)} comes out after tax, which covers the fringe benefits tax. The rest comes out before.`}</p>}
      </>,
    },
    {
      id: "deductions", title: "Deductions", clear: clear("work", "deductions", "offsets"),
      state: listed(input.workExpensesCents + input.otherDeductionsCents > 0 && money(input.workExpensesCents + input.otherDeductionsCents), input.otherOffsetsCents > 0 && `${money(input.otherOffsetsCents)} offsets`),
      body: <>
        <TextField tools={tools} name="work" label="Work expenses" unit="$" help={RATES[input.year].standardDeduction > 0 ? "From 2026–27 residents get $1,000 without receipts. Enter yours only if they come to more." : undefined} />
        <TextField tools={tools} name="deductions" label="Other deductions" unit="$" help="Donations, union fees, your tax agent, income protection." />
        <TextField tools={tools} name="offsets" label="Other tax offsets" unit="$" />
      </>,
    },
    {
      id: "income", title: "Other income", clear: clear("investments", "franking", "rent", "rentCosts", "gains"),
      state: listed(input.investmentIncomeCents + input.frankingCents > 0 && `${money(input.investmentIncomeCents + input.frankingCents)} investments`, input.rentCents + input.rentCostsCents > 0 && "Rental", input.capitalGainCents > 0 && `${money(input.capitalGainCents)} gains`),
      body: <>
        <div className="pay-pair pay-pair-even">
          <TextField tools={tools} name="investments" label="Interest and dividends" unit="$" />
          <TextField tools={tools} name="franking" label="Franking credits" unit="$" />
        </div>
        <div className="pay-pair pay-pair-even">
          <TextField tools={tools} name="rent" label="Rent received" unit="$" />
          <TextField tools={tools} name="rentCosts" label="Rental costs" unit="$" />
        </div>
        {input.year === "2027-28" && input.rentCostsCents > input.rentCents && <p className="tools-help">From July 2027 a loss on an established home bought after 12 May 2026 isn’t meant to reduce tax on pay. This still takes it off.</p>}
        <TextField tools={tools} name="gains" label="Net capital gain" unit="$" help="After losses and any discount." />
      </>,
    },
    {
      id: "business", title: "A side business", state: input.businessIncomeCents > 0 ? `${money(input.businessIncomeCents)} income` : "", clear: clear("business", "businessCosts", "smallBusiness"),
      body: <>
        <div className="pay-pair pay-pair-even">
          <TextField tools={tools} name="business" label="Business income, without GST" unit="$" />
          <TextField tools={tools} name="businessCosts" label="Business costs" unit="$" />
        </div>
        {input.businessCostsCents > input.businessIncomeCents && <p className="tools-help">A business loss usually carries forward unless it passes the ATO’s tests, so it isn’t taken off here.</p>}
        {input.businessIncomeCents > 0 && <Switch tools={tools} name="smallBusiness" label="Turnover is under $5 million" />}
        <p className="tools-help">The <a href="/tools/sole-trader-tax-calculator">sole trader tax calculator</a> has GST, set-asides and due dates.</p>
      </>,
    },
    {
      id: "medicare", title: "Medicare and age", state: listed(!form.cover && "No hospital cover", form.medicare !== "none" && "Exemption", form.senior && "Seniors offset"), clear: clear("cover", "medicare", "senior"),
      body: <>
        <Switch tools={tools} name="cover" label="I have private hospital cover all year"
          help={result.taxTime.surchargeWithoutCover > 0 ? `${form.cover ? "Without it you’d pay" : "Without it you pay"} a ${money(result.taxTime.surchargeWithoutCover)} Medicare levy surcharge.` : undefined} />
        <Switch tools={tools} name="senior" label="I’m of Age Pension age and qualify for the seniors offset" />
        <Choice tools={tools} name="medicare" label="Medicare levy exemption" options={[["none", "No exemption"], ["half", "Half"], ["full", "Full"]]} />
      </>,
    },
    {
      id: "family", title: "Partner and children", state: listed(form.partner && "Partner", family > 0 && children(family)),
      clear: clear("partner", "partnerIncome", "under5", "from5", "from13", "family", "care", "childSupportIn", "childSupportOut"),
      body: <>
        <Switch tools={tools} name="partner" label="I have a partner" />
        {form.partner && <TextField tools={tools} name="partnerIncome" label="Partner’s taxable income" unit="$" />}
        <fieldset className="pay-children"><legend>Dependent children</legend>
          <TextField tools={tools} name="under5" label="Under 5" />
          <TextField tools={tools} name="from5" label="5 to 12" />
          <TextField tools={tools} name="from13" label="13 to 19, studying" />
        </fieldset>
        {family > 0 && <Switch tools={tools} name="family" label="Estimate Family Tax Benefit"
          help={form.family && input.year !== "2026-27" ? "Only 2026–27 family payment rates are in here. Choose that year to see it." : undefined} />}
        {family > 0 && form.family && <>
          <TextField tools={tools} name="care" label="Nights in your care" unit="%" />
          <div className="pay-pair pay-pair-even">
            <TextField tools={tools} name="childSupportIn" label="Child support you get (a year)" unit="$" />
            <TextField tools={tools} name="childSupportOut" label="Child support you pay (a year)" unit="$" />
          </div>
        </>}
      </>,
    },
    {
      id: "payroll", title: "Leave and payroll", clear: clear("leaveWeeks", "superRate", "superNoLimit", "longYear"),
      state: listed(input.purchasedLeaveWeeks > 0 && `${input.purchasedLeaveWeeks} weeks bought`, input.superRate !== null && `${Math.round(result.super.rate * 1000) / 10}% super`, form.superNoLimit && "Super on everything", form.longYear && "52.18 weeks"),
      body: <>
        <TextField tools={tools} name="leaveWeeks" label="Extra leave you buy (weeks a year)" help="Spread over the year, the way a 48/52 arrangement works." />
        <TextField tools={tools} name="superRate" label="Employer super rate, if it’s different" unit="%" help={`The super guarantee is ${RATES[input.year].super.guarantee * 100}% in ${yearLabel(input.year)}. Enter 0 for none.`} />
        <Switch tools={tools} name="superNoLimit" label="My employer pays super on everything" help={`They can stop once you earn ${money(RATES[input.year].super.maximumBase * 100)} in the year.`} />
        <Switch tools={tools} name="longYear" label="Divide the year into 52.18 weeks" help="Some payrolls use the calendar’s exact length instead of 52 weeks." />
      </>,
    },
  ];
}

const wholeDollars = (cents: number) => money(Math.round(cents / 100) * 100).replace("-", "−");
/** A difference in words, so a sign is never the only clue. */
const changeFromKept = (cents: number) =>
  (cents === 0 ? "The same as the pay you kept" : `${money(Math.abs(cents))} ${cents > 0 ? "more" : "less"} than the pay you kept`);

function Display({ tools, keys, result, kept, keep, rise }: {
  readonly tools: PayTools; readonly keys: readonly PadKey[]; readonly result: PayResult; readonly kept: PayResult | null; readonly keep: () => void; readonly rise: (percent: number) => void;
}) {
  const { form, set } = tools;
  const cycle = result.input.cycle;
  const slip = result.payslips[cycle];
  const { taxTime } = result;
  const next = keptFromNextThousand(result.input, result);
  return <section className="pay-display" id="pay-result" aria-labelledby="pay-result-heading">
    <Signs always={[yearLabel(form.year), STATUS_SIGNS[form.status], form.includesSuper && "Super included", form.loan && "Study loan"]} keys={keys} />
    <SegmentedControl label="How often you’re paid" value={cycle} options={CYCLE_OPTIONS} onChange={(value) => set({ cycle: value as PayCycle })} block />
    <div className="pay-answer">
      <h2 id="pay-result-heading">In your account each {CYCLE_NAMES[cycle]}</h2>
      <p className="pay-answer-figure">{money(slip.net)}</p>
      {kept && <p className="pay-answer-change">{changeFromKept(slip.net - kept.payslips[cycle].net)}</p>}
    </div>
    <dl className="tools-result-list pay-lines">
      <div><dt>Pay before tax</dt><dd>{money(slip.gross)}</dd></div>
      {slip.beforeTax > 0 && <div><dt>Taken before tax</dt><dd>−{money(slip.beforeTax)}</dd></div>}
      <div><dt>Tax withheld</dt><dd>−{money(slip.tax)}</dd></div>
      {slip.loan > 0 && <div><dt>Study loan</dt><dd>−{money(slip.loan)}</dd></div>}
      {slip.afterTax > 0 && <div><dt>Taken after tax</dt><dd>−{money(slip.afterTax)}</dd></div>}
      <div><dt>Super, on top</dt><dd>{money(slip.super)}</dd></div>
      <div className="pay-lines-year"><dt>{taxTime.refund >= 0 ? "Likely refund at tax time" : "Likely bill at tax time"}</dt><dd>{money(Math.abs(taxTime.refund))}</dd></div>
    </dl>
    {slip.bonus && <p className="tools-help">Your one-off bonus of {money(slip.bonus.gross)} pays {money(slip.bonus.net)} after {money(slip.bonus.tax + slip.bonus.loan)} is withheld.</p>}
    <DollarBar title="Where each dollar goes" parts={eachDollar(result)} />
    <p className="pay-next">Of your next $1,000 a year, you keep <strong>{money(Math.max(0, next))}</strong>.</p>
    <div className="pay-keys">
      <Button className="tools-download" onClick={keep}>{kept ? "Keep this one instead" : "Compare with another pay"}</Button>
      <fieldset><legend>Try a pay rise</legend>
        {[3, 5, 10].map((percent) => <Button key={percent} variant="outline" onClick={() => rise(percent)}>+{percent}%</Button>)}
      </fieldset>
    </div>
  </section>;
}

function Compare({ kept, now, clear, back }: { readonly kept: { readonly form: PayForm; readonly result: PayResult }; readonly now: { readonly form: PayForm; readonly result: PayResult }; readonly clear: () => void; readonly back: () => void }) {
  const cycle = now.result.input.cycle;
  const rows: readonly (readonly [string, (result: PayResult) => number])[] = [
    [`In your account, each ${CYCLE_NAMES[cycle]}`, (result) => result.payslips[cycle].net],
    ["Yours to spend, over the year", (result) => result.taxTime.takeHome],
    ["Tax for the year", (result) => result.taxTime.total],
    ["Into your super fund", (result) => result.super.intoFund],
    ["Pay plus super", (result) => result.package],
  ];
  const same = payName(kept.form) === payName(now.form);
  return <section className="pay-sheet" id="pay-compare" aria-labelledby="pay-compare-heading">
    <header className="pay-sheet-head">
      <h2 className="tools-panel-title" id="pay-compare-heading">Side by side</h2>
      <p>To the nearest dollar.</p>
      <div className="pay-actions"><Button variant="outline" onClick={back}>Go back to the kept pay</Button><Button variant="ghost" onClick={clear}>Stop comparing</Button></div>
    </header>
    <table className="pay-table pay-compare">
      <caption className="sr-only">The pay you kept beside the pay you’re looking at now</caption>
      <thead><tr><th scope="col"><span className="sr-only">Amount</span></th>
        <th scope="col">Kept<span>{payName(kept.form)}</span></th><th scope="col">Now<span>{same ? "With your changes" : payName(now.form)}</span></th><th scope="col">Difference</th></tr></thead>
      <tbody>{rows.map(([label, read]) => {
        const before = read(kept.result), after = read(now.result);
        // Rounded from the exact difference, so it agrees with the display.
        const change = Math.round((after - before) / 100);
        return <tr key={label}><th scope="row">{label}</th><td>{wholeDollars(before)}</td><td>{wholeDollars(after)}</td>
          <td>{change === 0 ? "Same" : `${wholeDollars(Math.abs(change) * 100)} ${change > 0 ? "more" : "less"}`}</td></tr>;
      })}</tbody>
    </table>
  </section>;
}

function EveryPay({ result }: { readonly result: PayResult }) {
  const cycle = result.input.cycle;
  const columns = [["week", "Week"], ["fortnight", "Fortnight"], ["month", "Month"], ["year", "Year"]] as const;
  return <section className="pay-sheet" aria-labelledby="pay-each-heading">
    <header className="pay-sheet-head"><h2 className="tools-panel-title" id="pay-each-heading">On your payslip</h2>
      <p>{result.averaged ? "The year’s tax, spread evenly over your pays." : "What the ATO’s tables tell your employer to withhold."}</p></header>
    <table className="pay-table pay-each">
      <caption className="sr-only">Your pay each week, fortnight, month and year, in Australian dollars</caption>
      <thead><tr><th scope="col"><span className="sr-only">Line</span></th>{columns.map(([key, label]) => <th key={key} scope="col" data-shown={key === cycle || key === "year" ? "" : undefined}>{label}</th>)}</tr></thead>
      <tbody>{payslipRows(result).map((row) => <tr key={row.id} data-kind={row.kind}>
        <th scope="row">{row.label}</th>{columns.map(([key]) => <td key={key} data-shown={key === cycle || key === "year" ? "" : undefined}>{money(row.values[key]).replace("-", "−")}</td>)}
      </tr>)}</tbody>
    </table>
  </section>;
}

function TaxTime({ result }: { readonly result: PayResult }) {
  const { taxTime, input } = result;
  const year = RATES[input.year];
  return <section className="pay-sheet" aria-labelledby="pay-tax-heading">
    <header className="pay-sheet-head"><h2 className="tools-panel-title" id="pay-tax-heading">At tax time</h2>
      <p>The whole {yearLabel(input.year)} year, once offsets and deductions count.</p></header>
    <div className="pay-tax">
      <dl className="pay-steps">
        {taxTimeRows(result).map((row) => <div key={row.id} data-kind={row.kind}><dt>{row.label}</dt><dd>{money(row.cents).replace("-", "−")}</dd></div>)}
        <div data-kind="answer"><dt>{taxTime.refund >= 0 ? "Likely refund" : "Likely bill"}</dt><dd>{money(Math.abs(taxTime.refund))}</dd></div>
      </dl>
      <TaxLadder brackets={input.status === "foreign" ? year.foreign : input.status === "working-holiday" ? year.workingHoliday : year.resident} taxable={taxTime.taxable / 100} />
    </div>
    {input.status === "second-job" && input.mainJobCents === 0 && <p className="tools-notice" data-tone="warning">Add your main job’s pay above. Without it, this treats your second job as your only income.</p>}
    {year.heldOver && year.withholding !== null && <p className="tools-help">{year.heldOver}</p>}
    {result.super.division293 > 0 && <p className="tools-help">You’d also get a separate Division 293 bill of {money(result.super.division293)} for tax on super. You can pay it from your super.</p>}
  </section>;
}

function SuperAndFamily({ result }: { readonly result: PayResult }) {
  const { super: fund, family } = result;
  const topUps = fund.coContribution + fund.lowIncomeOffset;
  return <section className="pay-sheet" aria-labelledby="pay-super-heading">
    <header className="pay-sheet-head"><h2 className="tools-panel-title" id="pay-super-heading">{family ? "Super and family payments" : "Into super"}</h2><p>Over the year.</p></header>
    <div className="pay-tax">
      <dl className="pay-steps">
        <div><dt>From your employer ({Math.round(fund.rate * 1000) / 10}%)</dt><dd>{money(fund.employer)}</dd></div>
        {fund.sacrificed > 0 && <div><dt>From your pay, before tax</dt><dd>{money(fund.sacrificed)}</dd></div>}
        <div><dt>Tax on the way in (15%)</dt><dd>−{money(fund.contributionsTax)}</dd></div>
        {fund.afterTax > 0 && <div><dt>From your pay, after tax</dt><dd>{money(fund.afterTax)}</dd></div>}
        {topUps > 0 && <div><dt>Government top-ups</dt><dd>{money(topUps)}</dd></div>}
        <div data-kind="total"><dt>Into your fund</dt><dd>{money(fund.intoFund)}</dd></div>
      </dl>
      {family && <dl className="pay-steps">
        <div><dt>Family Tax Benefit Part A</dt><dd>{money(family.partA)}</dd></div>
        <div><dt>Family Tax Benefit Part B</dt><dd>{money(family.partB)}</dd></div>
        <div data-kind="total"><dt>Family payments for the year</dt><dd>{money(family.total)}</dd></div>
        <div><dt>Paid each fortnight</dt><dd>{money(family.fortnight)}</dd></div>
        <div><dt>Held until the year ends</dt><dd>{money(family.supplements)}</dd></div>
      </dl>}
    </div>
    {fund.afterTax > fund.afterTaxCap && <p className="tools-notice" data-tone="warning">After-tax contributions are over the {money(fund.afterTaxCap)} yearly cap.</p>}
  </section>;
}

function SoFar({ result }: { readonly result: PayResult }) {
  const { input, payslips } = result;
  const [first, setFirst] = useState("");
  const [to, setTo] = useState("");
  const slip = payslips[input.cycle];
  const pays = paysSoFar(input.year, input.cycle, first, to);
  const start = input.year.slice(0, 4);
  return <section className="pay-sheet" aria-labelledby="pay-so-far-heading">
    <header className="pay-sheet-head"><h2 className="tools-panel-title" id="pay-so-far-heading">This year so far</h2><p>Check it against the year to date on your payslip.</p></header>
    <div className="pay-dates">
      <div className="tools-field pay-field"><Label htmlFor="pay-first">First pay day this financial year</Label><Input id="pay-first" type="date" min={`${start}-07-01`} max={`${Number(start) + 1}-06-30`} value={first} onChange={(event) => setFirst(event.target.value)} /></div>
      <div className="tools-field pay-field"><Label htmlFor="pay-to">Up to</Label><Input id="pay-to" type="date" min={`${start}-07-01`} max={`${Number(start) + 1}-06-30`} value={to} onChange={(event) => setTo(event.target.value)} /></div>
    </div>
    {pays === null ? <p className="tools-help">{first && to ? `Both dates need to fall between 1 July ${start} and 30 June ${Number(start) + 1}, in order.` : "Add both dates to see your totals."}</p>
      : <dl className="pay-steps">
        <div><dt>Pays received</dt><dd>{pays}</dd></div><div><dt>Pay before tax</dt><dd>{money(slip.gross * pays)}</dd></div>
        <div><dt>Withheld</dt><dd>{money((slip.tax + slip.loan) * pays)}</dd></div><div><dt>Super</dt><dd>{money(slip.super * pays)}</dd></div>
        <div data-kind="total"><dt>In your account</dt><dd>{money(slip.net * pays)}</dd></div>
      </dl>}
  </section>;
}

export function PayCalculator() {
  const [form, setForm] = useState<PayForm>(DEFAULT_FORM);
  const [keptForm, setKeptForm] = useState<PayForm | null>(null);
  /** The pay on show came from a pay rise key, so the next key starts from the kept pay again. */
  const [risen, setRisen] = useState(false);
  useFiguresInLink(formFromLink, setForm);

  const { input, errors } = useMemo(() => readForm(form), [form]);
  const result = useMemo(() => calculatePay(input), [input]);
  const kept = useMemo(() => (keptForm ? { form: keptForm, result: calculatePay(readForm({ ...keptForm, cycle: form.cycle }).input) } : null), [keptForm, form.cycle]);
  const set = (patch: Partial<PayForm>) => { setForm((current) => ({ ...current, ...patch })); if (!("cycle" in patch)) setRisen(false); };
  const tools: PayTools = { prefix: "pay", form, errors, set };
  /** Keep this pay and go straight to the amount, ready for the other one. */
  function keep() {
    setKeptForm(form);
    setRisen(false);
    document.getElementById("pay-amount")?.focus();
  }
  function rise(percent: number) {
    const from = risen && keptForm ? { ...keptForm, cycle: form.cycle } : form;
    setKeptForm(from);
    setForm(raiseForm(from, percent));
    setRisen(true);
  }

  /** The last change of period, so changing straight back returns the figure that was typed. */
  const before = useRef<{ readonly from: PayForm; readonly to: PayForm } | null>(null);
  function changePeriod(patch: Partial<PayForm>): Partial<PayForm> {
    const last = before.current;
    const next = { ...form, ...patch };
    const returning = last && form.amount === last.to.amount && form.per === last.to.per && next.per === last.from.per;
    const settled = returning ? { ...patch, amount: last.from.amount } : patch;
    before.current = { from: form, to: { ...next, ...settled } };
    return settled;
  }

  const keys = payKeys(tools, result);
  const kind = payKind(form);
  const hourly = kind === "hour" || kind === "day";
  const slip = result.payslips[input.cycle];
  const change = kept ? slip.net - kept.result.payslips[input.cycle].net : 0;
  const mistakes = Object.keys(errors).length;
  return <div className="pay">
    <p className="pay-print">{payName(form)}, {yearLabel(form.year)} income year. An estimate from tammy.tax, not tax advice.</p>
    <div className="pay-bench">
      <section className="pay-main" aria-label="Pay details">
        <SegmentedControl label="What kind of pay" value={kind} options={KIND_OPTIONS} onChange={(value) => set(changePeriod(changeKind(form, value as PayKind)))} block />
        {kept && <p className="pay-kept">You kept {payName(kept.form)}. Type the other pay here, or <a href="#pay-compare">see them side by side</a>.</p>}
        <div className="pay-amount" data-alone={kind === "part" ? "" : undefined}>
          <TextField tools={tools} name="amount" label={kind === "part" ? "Full-time pay (a year)" : "Your pay"} unit="$" />
          {kind !== "part" && <Choice tools={tools} name="per" label="Paid" options={PER_OPTIONS} hideLabel choose={(per) => changePeriod(changePer(form, per as PayForm["per"]))} />}
        </div>
        {kind === "part" && <div className="pay-pair pay-pair-even">
          <TextField tools={tools} name="hours" label="Your hours a week" />
          <TextField tools={tools} name="fullTimeHours" label="Full-time hours" />
        </div>}
        {hourly && <div className="pay-pair pay-pair-even">
          {kind === "hour" ? <TextField tools={tools} name="hours" label="Hours a week" /> : <TextField tools={tools} name="days" label="Days a week" />}
          <TextField tools={tools} name="unpaidWeeks" label="Weeks without pay" />
        </div>}
        {(hourly || kind === "part") && <p className="tools-help">That’s about {money(result.basePay)} a year.</p>}
        <div className="pay-switches">
          <Switch tools={tools} name="includesSuper" label="Includes super" />
          <Switch tools={tools} name="loan" label="Study loan" />
        </div>
        <div className="pay-pair pay-pair-status">
          <Choice tools={tools} name="year" label="Income year" options={PAY_YEARS.toReversed().map((year) => [year, yearLabel(year)])} />
          <Choice tools={tools} name="status" label="Tax situation" options={[["resident", "Resident, main job"], ["second-job", "Resident, second job"], ["foreign", "Foreign resident"], ["working-holiday", "Working holiday visa"], ["no-tfn", "No tax file number"]]} />
        </div>
        {form.status === "second-job" && <TextField tools={tools} name="mainJob" label="Pay from your main job (a year, before tax)" unit="$" />}
        {form.status === "working-holiday" && <p className="tools-help">Your employer takes 15% until you’ve earned $45,000, then more. This shows the average over the year.</p>}
        {RATES[input.year].withholding === null && <p className="tools-help">{RATES[input.year].heldOver}</p>}
        {mistakes > 0 && <p className="tools-notice" data-tone="danger" role="alert">{mistakes === 1 ? "One entry needs fixing, and counts" : `${mistakes} entries need fixing, and count`} as nothing until then.</p>}
      </section>

      <Display tools={tools} keys={keys} result={result} kept={kept?.result ?? null} keep={keep} rise={rise} />
      <KeyPad title="Anything else?" keys={keys} startAgain={() => { setForm(DEFAULT_FORM); setKeptForm(null); before.current = null; }} />
    </div>
    <AnswerDock id="pay-result" label={`Each ${CYCLE_NAMES[input.cycle]}${change === 0 ? "" : `, ${money(Math.abs(change))} ${change > 0 ? "more" : "less"}`}`} value={money(slip.net)} />
    <output className="sr-only" aria-live="polite">{money(slip.net)} in your account each {CYCLE_NAMES[input.cycle]}{kept ? `. ${changeFromKept(slip.net - kept.result.payslips[input.cycle].net)}` : ""}.</output>

    <div className="pay-tape">
    {kept && <Compare kept={kept} now={{ form, result }} clear={() => setKeptForm(null)} back={() => { setForm({ ...kept.form, cycle: form.cycle }); setKeptForm(null); }} />}
    <EveryPay result={result} />
    <TaxTime result={result} />
    <div className="pay-two"><SuperAndFamily result={result} /><SoFar result={result} /></div>
    <KeepACopy id="pay" link={() => formToLink(form)} csv={() => payToCsv(form, result)} filename={`tammy-pay-${form.year}.csv`} />
    </div>
  </div>;
}

