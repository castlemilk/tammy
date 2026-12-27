"use client";
/** Parts the form-based tax calculators share. Styles live with the pay calculator, in app/tools/pay-calculator/pay.css. */
import { useEffect, useId, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { money, readMoney, type DollarShare } from "../lib/tools/calculator-form";
import { bracketTax } from "../lib/tools/pay/calculate";
import type { Bracket } from "../lib/tools/pay/rates";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select } from "./ui/select";

/** Fields that hold free text, one of a few choices, or yes and no. */
export type TextKeyOf<Form> = { [Key in keyof Form]-?: string extends Form[Key] ? Key : never }[keyof Form] & string;
export type ChoiceKeyOf<Form> = { [Key in keyof Form]-?: Form[Key] extends string ? (string extends Form[Key] ? never : Key) : never }[keyof Form] & string;
export type SwitchKeyOf<Form> = { [Key in keyof Form]-?: Form[Key] extends boolean ? Key : never }[keyof Form] & string;

/** Everything a field needs from the form, so each one stays a single line where it's used. */
export interface FormTools<Form> {
  /** Starts every field's id, so two calculators never share one. */
  readonly prefix: string;
  readonly form: Form;
  readonly errors: Readonly<Partial<Record<string, string>>>;
  readonly set: (patch: Partial<Form>) => void;
}
export type Options = readonly (readonly [string, string])[];

/** Tapping a field picks up the whole figure, so the next one typed replaces it. */
const pickUp = (event: FocusEvent<HTMLInputElement>) => event.currentTarget.select();
/** Enter is done with the field, and puts a phone's keyboard away. */
const putDown = (event: KeyboardEvent<HTMLInputElement>) => { if (event.key === "Enter") event.currentTarget.blur(); };

export function TextField<Form>({ tools, name, label, help, unit }: {
  readonly tools: FormTools<Form>; readonly name: TextKeyOf<Form>; readonly label: string; readonly help?: ReactNode; readonly unit?: "$" | "%";
}) {
  const id = `${tools.prefix}-${name}`;
  const error = tools.errors[name];
  const described = [help ? `${id}-help` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ");
  const put = (value: string) => tools.set({ [name]: value } as unknown as Partial<Form>);
  /** "90k" and "90000" both settle as "90,000" once you leave the field. */
  function settle(typed: string) {
    const cents = unit === "$" && typed.trim() !== "" ? readMoney(typed) : null;
    const tidy = cents === null ? typed : money(cents).replace("$", "");
    if (tidy !== typed) put(tidy);
  }
  return <div className="tools-field pay-field">
    <Label htmlFor={id}>{label}</Label>
    <span className="pay-affix" data-unit={unit}>
      {unit && <span aria-hidden="true">{unit}</span>}
      <Input id={id} inputMode="decimal" autoComplete="off" value={tools.form[name] as string}
        aria-invalid={error ? true : undefined} aria-describedby={described || undefined} enterKeyHint="done"
        onFocus={pickUp} onKeyDown={putDown} onBlur={(event) => settle(event.target.value)} onChange={(event) => put(event.target.value)} />
    </span>
    {error && <p className="tools-error" id={`${id}-error`}>{error}</p>}
    {help && <p className="tools-help" id={`${id}-help`}>{help}</p>}
  </div>;
}

export function Choice<Form>({ tools, name, label, options, hideLabel = false, choose }: {
  readonly tools: FormTools<Form>; readonly name: ChoiceKeyOf<Form>; readonly label: string; readonly options: Options; readonly hideLabel?: boolean;
  /** What else changes with this choice. Without it, only the choice does. */
  readonly choose?: (value: string) => Partial<Form>;
}) {
  const id = `${tools.prefix}-${name}`;
  return <div className="tools-field pay-field">
    <Label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>{label}</Label>
    <Select id={id} value={tools.form[name] as string} onChange={(event) => tools.set(choose ? choose(event.target.value) : { [name]: event.target.value } as unknown as Partial<Form>)}>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </Select>
  </div>;
}

export function Switch<Form>({ tools, name, label, help }: {
  readonly tools: FormTools<Form>; readonly name: SwitchKeyOf<Form>; readonly label: string; readonly help?: ReactNode;
}) {
  const id = `${tools.prefix}-${name}`;
  return <div className="pay-switch">
    <Label htmlFor={id}>
      <Checkbox id={id} checked={tools.form[name] as boolean} aria-describedby={help ? `${id}-help` : undefined}
        onChange={(event) => tools.set({ [name]: event.target.checked } as unknown as Partial<Form>)} />
      {label}
    </Label>
    {help && <p className="tools-help" id={`${id}-help`}>{help}</p>}
  </div>;
}

/** One key on the pad: a part of the form most people don't need, and what it holds right now. */
export interface PadKey {
  readonly id: string; readonly title: string;
  /** What's been added, in a few words. Empty when nothing has. */
  readonly state: string;
  readonly body: ReactNode;
  readonly clear: () => void;
  /** Runs as the key is pressed open, for a part that needs a first row. */
  readonly open?: () => void;
}
/**
 * Every option as a key, so they can all be seen at once. A lit key is in the answer and says what it holds;
 * pressing one opens its fields right under its row, with the first field ready to type in.
 */
export function KeyPad({ title, keys, startAgain }: { readonly title: string; readonly keys: readonly PadKey[]; readonly startAgain: () => void }) {
  const pad = useId();
  const [open, setOpen] = useState<readonly string[]>([]);
  function press(key: PadKey) {
    const opening = !open.includes(key.id);
    // The panel has to be on the page before its field can take the keyboard.
    flushSync(() => {
      if (opening) key.open?.();
      setOpen(opening ? [...open, key.id] : open.filter((id) => id !== key.id));
    });
    const first = opening ? document.getElementById(`${pad}-${key.id}`)?.querySelector("input, select, button") : null;
    if (first instanceof HTMLInputElement && first.type === "text") first.focus();
  }
  function done(key: PadKey) {
    setOpen(open.filter((id) => id !== key.id));
    document.getElementById(`${pad}-${key.id}-key`)?.focus();
  }
  return <section className="pay-pad" aria-labelledby={`${pad}-heading`}>
    <header>
      <h2 className="tools-panel-title" id={`${pad}-heading`}>{title}</h2>
      <Button variant="ghost" size="sm" onClick={() => { setOpen([]); startAgain(); }}>Start again</Button>
      <p className="tools-help">Press a key to add it. Lit keys are in the answer.</p>
    </header>
    <div className="pay-pad-keys">{keys.map((key) => {
      const id = `${pad}-${key.id}`;
      const isOpen = open.includes(key.id);
      return [
        <button key={key.id} type="button" className="pay-key" id={`${id}-key`} aria-expanded={isOpen} aria-controls={id} data-lit={key.state ? "" : undefined} onClick={() => press(key)}>
          <span>{key.title}</span>{key.state && <span className="pay-group-state">{key.state}</span>}<i aria-hidden="true" />
        </button>,
        <fieldset key={`${key.id}-panel`} className="pay-panel" id={id} aria-labelledby={`${id}-title`} data-open={isOpen ? "" : undefined}>
          <h3 className="tools-panel-subtitle" id={`${id}-title`}>{key.title}</h3>
          {key.body}
          <div className="pay-panel-foot">
            <Button variant="outline" size="sm" onClick={() => done(key)}>Done<span className="sr-only"> with {key.title}</span></Button>
            {key.state && <Button variant="ghost" size="sm" onClick={key.clear}>Clear<span className="sr-only"> {key.title}</span></Button>}
          </div>
        </fieldset>,
      ];
    })}</div>
  </section>;
}
/** Lit along the top of the display, like a calculator's own indicators: what this answer counts. */
export function Signs({ always, keys }: { readonly always: readonly (string | false)[]; readonly keys: readonly PadKey[] }) {
  const lit = [...always.filter((word) => word !== false), ...keys.filter((key) => key.state).map((key) => key.title)];
  return <ul className="pay-signs" aria-label="What this answer counts">{lit.map((word) => <li key={word}>{word}</li>)}</ul>;
}
/** What a key holds, as a short list. */
export const listed = (...parts: (string | false)[]) => parts.filter(Boolean).join(", ");

export function DollarBar({ title, parts }: { readonly title: string; readonly parts: readonly (DollarShare & { readonly share: number })[] }) {
  if (parts.length === 0) return null;
  return <div className="pay-dollar">
    <h3>{title}</h3>
    <div className="pay-dollar-bar" aria-hidden="true">{parts.map((part) => <span key={part.id} data-part={part.id} style={{ flexGrow: part.cents }} />)}</div>
    <ul>{parts.map((part) => <li key={part.id} data-part={part.id}>
      <span className="pay-dollar-key" aria-hidden="true" /><span>{part.label}</span><strong>{part.share}c</strong>
    </li>)}</ul>
  </div>;
}

/** Each tax bracket, and how much of the taxable income falls inside it. */
export function TaxLadder({ brackets, taxable }: { readonly brackets: readonly Bracket[]; readonly taxable: number }) {
  const steps = brackets[0]![0] > 0 ? [[0, 0] as const, ...brackets] : brackets;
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

/** Copy a link, save a spreadsheet, or print. Figures stay in the browser. */
export function KeepACopy({ id, link, csv, filename }: { readonly id: string; readonly link: () => string; readonly csv: () => string; readonly filename: string }) {
  const [notice, setNotice] = useState("");
  async function copyLink() {
    const address = `${window.location.origin}${window.location.pathname}#${link()}`;
    try {
      await navigator.clipboard.writeText(address);
      setNotice("Link copied. Anyone you give it to can see these figures.");
    } catch {
      window.history.replaceState(null, "", address);
      setNotice("The address bar now holds these figures. Copy it from there.");
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([csv()], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Spreadsheet saved to your downloads.");
  }
  return <section className="pay-copy" aria-labelledby={`${id}-copy-heading`}>
    <h2 className="tools-panel-title" id={`${id}-copy-heading`}>Keep a copy</h2>
    <div className="pay-actions">
      <Button variant="outline" onClick={() => void copyLink()}>Copy a link</Button>
      <Button variant="outline" onClick={download}>Download a spreadsheet</Button>
      <Button variant="outline" onClick={() => window.print()}>Print</Button>
    </div>
    <output className="tools-help">{notice || "Figures travel in the link itself, after the #, so they never reach our server."}</output>
  </section>;
}

/** The answer waits at the bottom edge while you set things up and the display itself is out of view. */
export function AnswerDock({ id, label, value }: { /** The display's id; its heading is this plus "-heading". */ readonly id: string; readonly label: string; readonly value: string }) {
  const [away, setAway] = useState(true);
  useEffect(() => {
    const answer = document.getElementById(`${id}-heading`)?.parentElement;
    const bench = answer?.closest(".pay-bench");
    if (!answer || !bench || typeof IntersectionObserver === "undefined") return;
    const seen = new Map<Element, boolean>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) seen.set(entry.target, entry.isIntersecting);
      setAway(!seen.get(answer) && seen.get(bench) === true);
    }, { rootMargin: "-100px 0px -72px 0px" });
    observer.observe(answer);
    observer.observe(bench);
    return () => observer.disconnect();
  }, [id]);
  return <a className="pay-dock" href={`#${id}`} data-away={away ? "" : undefined}><span>{label}</span><strong>{value}</strong></a>;
}

/** Open a copied link: its figures follow the #. Section links use one too, so look for a pair. */
export function useFiguresInLink<Form>(read: (fragment: string) => Form, setForm: (form: Form) => void) {
  useEffect(() => {
    function openLink() {
      if (window.location.hash.includes("=")) setForm(read(window.location.hash));
    }
    const frame = window.requestAnimationFrame(openLink);
    window.addEventListener("hashchange", openLink);
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener("hashchange", openLink); };
  }, [read, setForm]);
}
