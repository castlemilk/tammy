# Pay calculator, 27 December 2026

A thirteenth free tool at `/tools/pay-calculator`: take-home pay, tax withheld, the year's tax, study loan, super, packaging and Family Tax Benefit for Australian employees, 2021–22 to 2027–28. It uses the shipped Instrument system and adds no palette, control or motion pattern. The site has one light theme, so the tool has one too.

## Baseline

Checked on 27 December 2026 against tammy.tax and master `98bda97`: the tools hub, the GST calculator (inputs on paper, answer on the graphite display) and the 12-week forecast (working panels and a figures table).

## Options

| Option | How it works | Trade-off |
| --- | --- | --- |
| A. One long form, then a results table | Every field in view, answer at the end | Matches every feature, but on a phone the answer is several screens from the question |
| **B. The desk calculator (chosen)** | Four questions, the answer on the graphite display, and closed drawers that say what's in them | Uncommon inputs take one more press |
| C. Step by step | One question at a time, answer last | Friendly once, slow every time after, and it can't show the answer change as you type |

B, because most people need only their pay, and the ones who need a novated lease can find it without anyone else scrolling past it. On a 390 by 760 phone the pay, the year and the answer share the first screen. Once the display scrolls away, the answer waits at the bottom edge.

## What it does that a table can't

- **Two tax figures, kept apart.** The payslip follows the ATO's pay tables. Tax time follows the year's rates, offsets and deductions. The difference is shown as a likely refund or bill.
- **Where each dollar goes**, and what is left of the next $1,000.
- **Two pays side by side**, or one press for a 3%, 5% or 10% rise.
- **Everything stays in the browser.** A copied link carries the figures after the `#`, which browsers don't send to a server.

## Figures

Each rate is in `apps/site/lib/tools/pay/rates.ts` with its government source, read on 27 December 2026. `apps/site/tests/pay-calculator.test.ts` holds the ATO's own samples:

- 46 weekly earnings at every edge of the July 2026 pay tables, on all five scales, plus the same pays fortnightly and a set of monthly ones
- the three worked study loan examples from Schedule 8, and the 2023–24 weekly bands
- the base tax at each bracket for residents, foreign residents and working holiday makers
- the ATO's Medicare levy family example ($92.90)

Known limits, all said on the page: 2026–27 Medicare low-income thresholds aren't published yet, so 2025–26 ones stand in; 2027–28 has no pay tables, so its tax is spread evenly; the seniors offset for 2026–27 follows the ATO's formula because no table is out yet; Family Tax Benefit covers 2026–27 only.

## Before and after

`/tools/pay-calculator` is new, so there is no before. Pictures are of this branch's source rendered in Chromium on the live site's own shell, stylesheets and fonts. The two whole-tool pictures leave out the site header.

At 1440, 700, 390 and 320 pixels wide, with every drawer open and one entry in error, nothing scrolls sideways and paired fields line up. Not checked: Safari, a real phone, a screen reader and paper print.

| Phone, 390px | Desktop, 1440px |
| --- | --- |
| [First screen](assets/evidence/pay-calculator/phone-first.webp) | [First screen](assets/evidence/pay-calculator/desktop-first.webp) |
| [Whole tool, every drawer open](assets/evidence/pay-calculator/phone-open.webp) | [Comparing two pays](assets/evidence/pay-calculator/desktop-open.webp) |
| [The answer at the bottom edge while you scroll](assets/evidence/pay-calculator/phone-dock.webp) | |
