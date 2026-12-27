"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { bracketTax, calculatePay, type PayCycle, type PayResult } from "../lib/tools/pay/calculate";
import {
  DEFAULT_FORM, eachDollar, formFromLink, formToLink, keptFromNextThousand, MAX_OVERTIME, money, NEW_OVERTIME, payName, paysSoFar,
  payslipRows, payToCsv, raiseForm, readForm, taxTimeRows,
  type ChoiceKey, type FormErrors, type OvertimeRow, type PayForm, type Per, type SwitchKey, type TextKey,
} from "../lib/tools/pay/form";
import { PAY_YEARS, RATES } from "../lib/tools/pay/rates";
import { SegmentedControl } from "./gamma/segmented-control";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select } from "./ui/select";

const yearLabel = (year: string) => year.replace("-", "–");
const CYCLE_OPTIONS = [{ value: "week", label: "Weekly" }, { value: "fortnight", label: "Fortnightly" }, { value: "month", label: "Monthly" }];
const CYCLE_NAMES: Record<PayCycle, string> = { week: "week", fortnight: "fortnight", month: "month" };
const PER_OPTIONS: readonly (readonly [string, string])[] = [["year", "a year"], ["month", "a month"], ["fortnight", "a fortnight"], ["week", "a week"], ["day", "a day"], ["hour", "an hour"]];
const REGULAR = PER_OPTIONS.slice(0, 4);
const WITH_PERCENT = [...REGULAR, ["percent", "% of base pay"]] as const;

/** Everything a field needs from the form, so each one stays a single line where it's used. */
interface FormTools {
  readonly form: PayForm;
  readonly errors: FormErrors;
  readonly set: (patch: Partial<PayForm>) => void;
}

function TextField({ tools, name, label, help, unit }: { readonly tools: FormTools; readonly name: TextKey; readonly label: string; readonly help?: ReactNode; readonly unit?: "$" | "%" }) {
  const error = tools.errors[name];
  const described = [help ? `pay-${name}-help` : "", error ? `pay-${name}-error` : ""].filter(Boolean).join(" ");
  return <div className="tools-field pay-field">
    <Label htmlFor={`pay-${name}`}>{label}</Label>
    <span className="pay-affix" data-unit={unit}>
      {unit && <span aria-hidden="true">{unit}</span>}
      <Input id={`pay-${name}`} inputMode="decimal" autoComplete="off" value={tools.form[name]}
        aria-invalid={error ? true : undefined} aria-describedby={described || undefined}
        onChange={(event) => tools.set({ [name]: event.target.value })} />
    </span>
    {error && <p className="tools-error" id={`pay-${name}-error`}>{error}</p>}
    {help && <p className="tools-help" id={`pay-${name}-help`}>{help}</p>}
  </div>;
}

function Choice({ tools, name, label, options, hideLabel = false }: {
  readonly tools: FormTools; readonly name: ChoiceKey; readonly label: string; readonly options: readonly (readonly [string, string])[]; readonly hideLabel?: boolean;
}) {
  return <div className="tools-field pay-field">
    <Label htmlFor={`pay-${name}`} className={hideLabel ? "sr-only" : undefined}>{label}</Label>
    <Select id={`pay-${name}`} value={tools.form[name]} onChange={(event) => tools.set({ [name]: event.target.value })}>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </Select>
  </div>;
}

/** An amount beside how often it's paid. */
function Regular({ tools, name, per, label, percent = false, help }: {
  readonly tools: FormTools; readonly name: TextKey; readonly per: ChoiceKey; readonly label: string; readonly percent?: boolean; readonly help?: ReactNode;
}) {
  return <div className="pay-pair">
    <TextField tools={tools} name={name} label={label} unit={tools.form[per] === "percent" ? undefined : "$"} help={help} />
    <Choice tools={tools} name={per} label={`${label}: how often`} options={percent ? WITH_PERCENT : REGULAR} hideLabel />
  </div>;
}

function Switch({ tools, name, label, help }: { readonly tools: FormTools; readonly name: SwitchKey; readonly label: string; readonly help?: ReactNode }) {
  return <div className="pay-switch">
    <Label htmlFor={`pay-${name}`}>
      <Checkbox id={`pay-${name}`} checked={tools.form[name]} aria-describedby={help ? `pay-${name}-help` : undefined}
        onChange={(event) => tools.set({ [name]: event.target.checked })} />
      {label}
    </Label>
    {help && <p className="tools-help" id={`pay-${name}-help`}>{help}</p>}
  </div>;
}

/** A closed group says what's in it, so nothing added is ever hidden. */
function Group({ title, state, children }: { readonly title: string; readonly state: string; readonly children: ReactNode }) {
  return <details className="pay-group">
    <summary><span>{title}</span><span className="pay-group-state" data-used={state ? "" : undefined}>{state || "None"}</span></summary>
    <div className="pay-group-body">{children}</div>
  </details>;
}

function OvertimeLines({ tools }: { readonly tools: FormTools }) {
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

const list = (...parts: (string | false)[]) => parts.filter(Boolean).join(", ");
const children = (count: number) => (count === 1 ? "1 child" : `${count} children`);

function Extras({ tools, result }: { readonly tools: FormTools; readonly result: PayResult }) {
  const { form, set } = tools;
  const { input } = result;
  const family = input.under5 + input.from5 + input.from13;
  const hourly = form.per === "hour" || form.per === "day";
  return <section className="pay-extras" aria-labelledby="pay-extras-heading">
    <h2 className="tools-panel-title" id="pay-extras-heading">More about your pay</h2>
    <p className="tools-help">Open only what applies. The answer changes as you type.</p>
    <Group title="Hours and leave" state={list(form.partTime && !hourly && `${input.hoursPerWeek} of ${input.fullTimeHours} hours`, input.unpaidWeeks > 0 && hourly && `${input.unpaidWeeks} weeks unpaid`, input.purchasedLeaveWeeks > 0 && `${input.purchasedLeaveWeeks} weeks bought`)}>
      {form.per === "year" && <>
        <Switch tools={tools} name="partTime" label="I’m paid part of a full-time salary" />
        {form.partTime && <div className="pay-pair pay-pair-even">
          <TextField tools={tools} name="hours" label="Your hours a week" />
          <TextField tools={tools} name="fullTimeHours" label="Full-time hours" />
        </div>}
      </>}
      {hourly && <TextField tools={tools} name="unpaidWeeks" label="Weeks a year without pay" help="Leave, public holidays and shutdowns you aren’t paid for, if you’re casual." />}
      <TextField tools={tools} name="leaveWeeks" label="Extra leave you buy (weeks a year)" help="Spread over the year, the way a 48/52 arrangement works." />
      <Switch tools={tools} name="longYear" label="Divide the year into 52.18 weeks" help="Some payrolls use the calendar’s exact length instead of 52 weeks." />
    </Group>
    <Group title="Overtime, bonus and allowances" state={list(result.overtimePay > 0 && `${money(result.overtimePay)} overtime`, result.bonusPay > 0 && `${money(result.bonusPay)} bonus`, input.allowanceTaxableCents + input.allowanceTaxFreeCents > 0 && `${money(input.allowanceTaxableCents + input.allowanceTaxFreeCents)} allowances`)}>
      <OvertimeLines tools={tools} />
      <Regular tools={tools} name="bonus" per="bonusPer" label="Bonus or commission" percent />
      {input.bonusCents > 0 && <>
        <Switch tools={tools} name="bonusSuper" label="The bonus includes super" />
        <Switch tools={tools} name="bonusToSuper" label="Put the whole bonus into super" />
      </>}
      <Regular tools={tools} name="allowance" per="allowancePer" label="Taxed allowances" />
      {input.allowanceTaxableCents + input.allowanceTaxFreeCents > 0 && <Switch tools={tools} name="allowanceSuper" label="Employer pays super on allowances" />}
      <Regular tools={tools} name="taxFree" per="taxFreePer" label="Tax-free allowances or refunds" />
    </Group>
    <Group title="Super" state={list(result.super.sacrificed > 0 && `${money(result.super.sacrificed)} before tax`, input.superAfterTaxCents > 0 && `${money(input.superAfterTaxCents)} after tax`, input.superRate !== null && `${Math.round(result.super.rate * 1000) / 10}% employer`)}>
      <Regular tools={tools} name="sacrifice" per="sacrificePer" label="Salary sacrifice into super" percent
        help={result.super.overCap > 0 ? `This goes ${money(result.super.overCap)} over your ${money(result.super.cap)} cap. The extra is taxed as pay, with 15% credited.` : `${money(result.super.capLeft)} of your ${money(result.super.cap)} before-tax cap is left this year.`} />
      {result.super.capLeft > 0 && <Button variant="outline" className="pay-add" onClick={() => set({ sacrificePer: "year", sacrifice: money(input.superSacrificeCents + Math.round((result.basePay * input.superSacrificePercent) / 100) + result.super.capLeft).replace("$", "") })}>Use the rest of the cap</Button>}
      <Regular tools={tools} name="afterTax" per="afterTaxPer" label="After-tax contributions" help="Not claimed as a deduction. Low and middle incomes may get a government co-contribution." />
      <TextField tools={tools} name="superRate" label="Employer rate, if it’s different" unit="%" help={`The super guarantee is ${RATES[input.year].super.guarantee * 100}% in ${yearLabel(input.year)}. Enter 0 for none.`} />
      <Switch tools={tools} name="superNoLimit" label="My employer pays super on everything" help={`They can stop once you earn ${money(RATES[input.year].super.maximumBase * 100)} in the year.`} />
      <TextField tools={tools} name="unusedCap" label="Unused cap from earlier years" unit="$" help="Up to five years’ worth, if your super was under $500,000 last 30 June. It’s in myGov." />
      {form.partner && <TextField tools={tools} name="spouseSuper" label="Paid into your partner’s super (a year)" unit="$" />}
    </Group>
    <Group title="Car and salary packaging" state={list(input.carCostCents > 0 && "Car lease", result.packaging.reportable > 0 && `${money(result.packaging.reportable)} reportable`, input.otherSacrificeCents > 0 && `${money(input.otherSacrificeCents)} other`)}>
      <div className="pay-pair pay-pair-even">
        <TextField tools={tools} name="carCost" label="Novated lease cost (a year)" unit="$" />
        <TextField tools={tools} name="carValue" label="Car price, with GST" unit="$" />
      </div>
      <Switch tools={tools} name="electric" label="It’s fully electric or hydrogen" help="Plug-in hybrids don’t count from April 2025." />
      {input.carCostCents > 0 && <p className="tools-help">{result.packaging.carExempt
        ? "Free of fringe benefits tax, so all of it comes out before tax. Its value still counts for study loans and family payments."
        : `${money(result.packaging.carAfterTax)} comes out after tax, which covers the fringe benefits tax. The rest comes out before.`}</p>}
      <Choice tools={tools} name="employer" label="Your employer" options={[["none", "An ordinary employer"], ["hospital", "A public hospital or ambulance service"], ["charity", "A charity or public benevolent institution"]]} />
      {form.employer !== "none" && <Regular tools={tools} name="packaged" per="packagedPer" label="Living costs you package"
        help={result.packaging.overLimit > 0 ? `That’s ${money(result.packaging.overLimit)} over the tax-free limit of ${money(result.packaging.limit)}. Your employer would owe fringe benefits tax on it.` : `Tax free up to ${money(result.packaging.limit)} in a fringe benefits year.`} />}
      <Regular tools={tools} name="other" per="otherPer" label="Other pay you give up before tax" />
      <TextField tools={tools} name="reportable" label="Other reportable fringe benefits" unit="$" help="The amount on your income statement. It isn’t taxed, but it counts for study loans, the surcharge and family payments." />
    </Group>
    <Group title="Deductions and other income" state={list(input.workExpensesCents + input.otherDeductionsCents > 0 && `${money(input.workExpensesCents + input.otherDeductionsCents)} deductions`, result.taxTime.otherIncome !== 0 && `${money(result.taxTime.otherIncome)} income`)}>
      <TextField tools={tools} name="work" label="Work expenses" unit="$" help={RATES[input.year].standardDeduction > 0 ? "From 2026–27 residents get $1,000 without receipts. Enter yours only if they come to more." : undefined} />
      <TextField tools={tools} name="deductions" label="Other deductions" unit="$" help="Donations, union fees, your tax agent, income protection." />
      <div className="pay-pair pay-pair-even">
        <TextField tools={tools} name="investments" label="Interest and dividends" unit="$" />
        <TextField tools={tools} name="franking" label="Franking credits" unit="$" />
      </div>
      <div className="pay-pair pay-pair-even">
        <TextField tools={tools} name="rent" label="Rent received" unit="$" />
        <TextField tools={tools} name="rentCosts" label="Rental costs" unit="$" />
      </div>
      {input.year === "2027-28" && input.rentCostsCents > input.rentCents && <p className="tools-help">From July 2027 a loss on an established home bought after 12 May 2026 isn’t meant to reduce tax on pay. This still takes it off.</p>}
      <div className="pay-pair pay-pair-even">
        <TextField tools={tools} name="business" label="Business income, without GST" unit="$" />
        <TextField tools={tools} name="businessCosts" label="Business costs" unit="$" />
      </div>
      {input.businessCostsCents > input.businessIncomeCents && <p className="tools-help">A business loss usually carries forward unless it passes the ATO’s tests, so it isn’t taken off here.</p>}
      {input.businessIncomeCents > 0 && <Switch tools={tools} name="smallBusiness" label="Turnover is under $5 million" />}
      <div className="pay-pair pay-pair-even">
        <TextField tools={tools} name="gains" label="Net capital gain" unit="$" help="After losses and any discount." />
        <TextField tools={tools} name="offsets" label="Other tax offsets" unit="$" />
      </div>
    </Group>
    <Group title="Medicare, partner and children" state={list(!form.cover && "No hospital cover", form.medicare !== "none" && "Medicare exemption", form.senior && "Seniors offset", form.partner && "Partner", family > 0 && children(family))}>
      <Switch tools={tools} name="cover" label="I have private hospital cover all year"
        help={result.taxTime.surchargeWithoutCover > 0 ? `${form.cover ? "Without it you’d pay" : "Without it you pay"} a ${money(result.taxTime.surchargeWithoutCover)} Medicare levy surcharge.` : undefined} />
      <Choice tools={tools} name="medicare" label="Medicare levy exemption" options={[["none", "No exemption"], ["half", "Half"], ["full", "Full"]]} />
      <Switch tools={tools} name="senior" label="I’m of Age Pension age and qualify for the seniors offset" />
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
    </Group>
  </section>;
}

function DollarBar({ result }: { readonly result: PayResult }) {
  const parts = eachDollar(result);
  if (parts.length === 0) return null;
  return <div className="pay-dollar">
    <h3>Where each dollar goes</h3>
    <div className="pay-dollar-bar" aria-hidden="true">{parts.map((part) => <span key={part.id} data-part={part.id} style={{ flexGrow: part.cents }} />)}</div>
    <ul>{parts.map((part) => <li key={part.id} data-part={part.id}>
      <span className="pay-dollar-key" aria-hidden="true" /><span>{part.label}</span><strong>{part.share}c</strong>
    </li>)}</ul>
  </div>;
}

const wholeDollars = (cents: number) => money(Math.round(cents / 100) * 100).replace("-", "−");
/** A difference in words, so a sign is never the only clue. */
const changeFromKept = (cents: number) =>
  (cents === 0 ? "The same as the pay you kept" : `${money(Math.abs(cents))} ${cents > 0 ? "more" : "less"} than the pay you kept`);

function Display({ tools, result, kept, keep, rise }: { readonly tools: FormTools; readonly result: PayResult; readonly kept: PayResult | null; readonly keep: () => void; readonly rise: (percent: number) => void }) {
  const { set } = tools;
  const cycle = result.input.cycle;
  const slip = result.payslips[cycle];
  const { taxTime } = result;
  const next = keptFromNextThousand(result.input, result);
  return <section className="pay-display" id="pay-result" aria-labelledby="pay-result-heading">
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
    <DollarBar result={result} />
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

function Ladder({ result }: { readonly result: PayResult }) {
  const { input, taxTime } = result;
  const year = RATES[input.year];
  const brackets = input.status === "foreign" ? year.foreign : input.status === "working-holiday" ? year.workingHoliday : year.resident;
  const steps = brackets[0]![0] > 0 ? [[0, 0] as const, ...brackets] : brackets;
  const taxable = taxTime.taxable / 100;
  const inside = steps.map(([over], index) => Math.max(0, Math.min(taxable, steps[index + 1]?.[0] ?? Number.POSITIVE_INFINITY) - over));
  const widest = Math.max(1, ...inside);
  return <div className="pay-ladder">
    <h3 className="tools-panel-subtitle">Each slice is taxed at its own rate</h3>
    <ul>{steps.map(([over, rate], index) => {
      const top = steps[index + 1]?.[0];
      const amount = inside[index]!;
      return <li key={over} data-empty={amount === 0 ? "" : undefined}>
        <span>{rate === 0 ? "No tax" : `${Math.round(rate * 1000) / 10}%`}</span>
        <span>{top ? `${over === 0 ? "Up" : `$${over.toLocaleString("en-AU")}`} to $${top.toLocaleString("en-AU")}` : `Over $${over.toLocaleString("en-AU")}`}</span>
        <span>{amount === 0 ? "None" : money(bracketTax(over + amount, brackets) - bracketTax(over, brackets))}</span>
        <i aria-hidden="true"><b style={{ transform: `scaleX(${amount / widest})` }} /></i>
      </li>;
    })}</ul>
  </div>;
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
      <Ladder result={result} />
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

function KeepACopy({ form, result }: { readonly form: PayForm; readonly result: PayResult }) {
  const [notice, setNotice] = useState("");
  async function copyLink() {
    const link = `${window.location.origin}${window.location.pathname}#${formToLink(form)}`;
    try {
      await navigator.clipboard.writeText(link);
      setNotice("Link copied. Anyone you give it to can see these figures.");
    } catch {
      window.history.replaceState(null, "", link);
      setNotice("The address bar now holds these figures. Copy it from there.");
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([payToCsv(form, result)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `tammy-pay-${form.year}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Spreadsheet saved to your downloads.");
  }
  return <section className="pay-copy" aria-labelledby="pay-copy-heading">
    <h2 className="tools-panel-title" id="pay-copy-heading">Keep a copy</h2>
    <div className="pay-actions">
      <Button variant="outline" onClick={() => void copyLink()}>Copy a link</Button>
      <Button variant="outline" onClick={download}>Download a spreadsheet</Button>
      <Button variant="outline" onClick={() => window.print()}>Print</Button>
    </div>
    <output className="tools-help">{notice || "Figures travel in the link itself, after the #, so they never reach our server."}</output>
  </section>;
}

/** The answer at the bottom edge whenever the display itself is out of view. */
function Dock({ cycle, net }: { readonly cycle: PayCycle; readonly net: number }) {
  const [away, setAway] = useState(true);
  useEffect(() => {
    const display = document.getElementById("pay-result-heading");
    if (!display || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setAway(!entry?.isIntersecting), { rootMargin: "-100px 0px -72px 0px" });
    observer.observe(display.parentElement ?? display);
    return () => observer.disconnect();
  }, []);
  return <a className="pay-dock" href="#pay-result" data-away={away ? "" : undefined}><span>Each {CYCLE_NAMES[cycle]}</span><strong>{money(net)}</strong></a>;
}

export function PayCalculator() {
  const [form, setForm] = useState<PayForm>(DEFAULT_FORM);
  const [keptForm, setKeptForm] = useState<PayForm | null>(null);
  /** The pay on show came from a pay rise key, so the next key starts from the kept pay again. */
  const [risen, setRisen] = useState(false);
  useEffect(() => {
    // A copied link carries its figures after the #. Section links use one too, so look for a pair.
    function openLink() {
      if (window.location.hash.includes("=")) setForm(formFromLink(window.location.hash));
    }
    const frame = window.requestAnimationFrame(openLink);
    window.addEventListener("hashchange", openLink);
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener("hashchange", openLink); };
  }, []);

  const { input, errors } = useMemo(() => readForm(form), [form]);
  const result = useMemo(() => calculatePay(input), [input]);
  const kept = useMemo(() => (keptForm ? { form: keptForm, result: calculatePay(readForm({ ...keptForm, cycle: form.cycle }).input) } : null), [keptForm, form.cycle]);
  const set = (patch: Partial<PayForm>) => { setForm((current) => ({ ...current, ...patch })); if (!("cycle" in patch)) setRisen(false); };
  const tools: FormTools = { form, errors, set };
  function keep() {
    setKeptForm(form);
    setRisen(false);
  }
  function rise(percent: number) {
    const from = risen && keptForm ? { ...keptForm, cycle: form.cycle } : form;
    setKeptForm(from);
    setForm(raiseForm(from, percent));
    setRisen(true);
  }

  const mistakes = Object.keys(errors).length;
  const hourly = form.per === "hour" || form.per === "day";
  const slip = result.payslips[input.cycle];
  return <div className="pay">
    <p className="pay-print">{payName(form)}, {yearLabel(form.year)} income year. An estimate from tammy.tax, not tax advice.</p>
    <div className="pay-bench">
      <section className="pay-main" aria-label="Pay details">
        <div className="pay-amount">
          <TextField tools={tools} name="amount" label="Your pay" unit="$" />
          <Choice tools={tools} name="per" label="Paid" options={PER_OPTIONS} hideLabel />
        </div>
        {form.per === "hour" && <TextField tools={tools} name="hours" label="Hours a week" />}
        {form.per === "day" && <TextField tools={tools} name="days" label="Days a week" />}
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
        {hourly && <p className="tools-help">That’s about {money(result.basePay)} a year.</p>}
      </section>

      <Display tools={tools} result={result} kept={kept?.result ?? null} keep={keep} rise={rise} />
      <div className="pay-more">
        <Extras tools={tools} result={result} />
        <div className="pay-actions"><Button variant="ghost" onClick={() => { setForm(DEFAULT_FORM); setKeptForm(null); }}>Start again</Button></div>
      </div>
      <Dock cycle={input.cycle} net={slip.net} />
    </div>

    {mistakes > 0 && <p className="tools-notice" data-tone="danger" role="alert">{mistakes === 1 ? "One entry needs fixing, and counts" : `${mistakes} entries need fixing, and count`} as nothing until then.</p>}
    <output className="sr-only" aria-live="polite">{money(slip.net)} in your account each {CYCLE_NAMES[input.cycle]}{kept ? `. ${changeFromKept(slip.net - kept.result.payslips[input.cycle].net)}` : ""}.</output>

    {kept && <Compare kept={kept} now={{ form, result }} clear={() => setKeptForm(null)} back={() => { setForm({ ...kept.form, cycle: form.cycle }); setKeptForm(null); }} />}
    <EveryPay result={result} />
    <TaxTime result={result} />
    <div className="pay-two"><SuperAndFamily result={result} /><SoFar result={result} /></div>
    <KeepACopy form={form} result={result} />
  </div>;
}

