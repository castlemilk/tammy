# Sole trader tax calculator, 27 December 2026

A fourteenth free tool at `/tools/sole-trader-tax-calculator`: the share of every payment to put away for GST, income tax, Medicare and a study loan, and the dates it falls due, for 2024–25 to 2027–28. It sits on the [pay calculator](2026-12-27-pay-calculator.md) and shares its rates, fields and sheets, so it adds no palette, control or motion pattern. The setup was reworked later the same day: see [Setting up the two tax calculators](2026-12-27-tax-calculators-setup.md).

## Baseline

Compared on 27 December 2026 with tammy.tax at master `98bda97` and with the pay calculator branch at `d834a53`.

## Options

| Option | What leads | Trade-off |
| --- | --- | --- |
| A. The year's tax bill | One total, as most tax calculators show | Right, but it arrives a year too late to help someone deciding what to spend today |
| **B. A share of every payment (chosen)** | One percentage, then the year, the month and the payment that just arrived | Assumes the year goes the way you typed it |
| C. A calendar of what's due | Dates and amounts first | Useful after the first year, hard to act on before it |

B, because a sole trader's problem is each payment as it lands. The calendar from C follows as a sheet, and the bill from A is the last line of the working.

## What it does

- **One percentage, rounded up**, so putting it aside never falls short of the estimate.
- **Just been paid?** splits one payment on the spot.
- **A wage alongside.** Profit is taxed on top of it, and the tax an employer already took comes off. Left empty, that tax comes from the ATO's pay tables.
- **When it falls due.** Activity statements by quarter, month or year, PAYG instalments, and the bill after the return. It warns about next year's instalments when this return would bring them on.
- **GST registration.** Unregistered, it says how far off the $75,000 threshold is, or that it has been reached.
- **Links, not repeats:** the GST calculator, the Simpler BAS workpaper and the tax checklist keep their jobs.

## Figures

Brackets, offsets, Medicare, study loans and super caps come from `lib/tools/pay/rates.ts`. What's new is in `lib/tools/sole-trader/rates.ts`, with its government source, read on 27 December 2026. `tests/sole-trader-tax.test.ts` checks:

- the ATO's base tax at each bracket for 2024–25 to 2026–27, and the step one dollar past each edge
- the PAYG instalment examples (Rob, $7,544; Danielle, $20,437). The ATO doesn’t date them, but both amounts fit the 2020–21 brackets
- study loan repayments at each band's start, the 1,440-hour home-office example, and the kilometre rates and limit
- the GST threshold to the cent, the $20,000 and $250,000 loss tests, and the ATO's activity statement dates
- the same total as the pay calculator for 108 mixes of year, wage and business profit

Known limits, said on the page: the 2026–27 home-hours rate isn't listed yet, so 2025–26's stands in; 2026–27 Medicare low-income thresholds aren't out; 2027–28 is an early look; public holidays aren't checked. The ATO's own calculators were shut down from 24 December 2026 to 4 January 2027, so nothing was compared with them.

## Shared code

The pay calculator's fields, drawers, dollar bar, tax ladder, copy and dock moved to `components/calculator-parts.tsx`, and its reading, link and CSV helpers to `lib/tools/calculator-form.ts`. Its figures and tests are unchanged. One visible change: below 360px its pay amount now takes the full width, because `90,000` was cut off.

## Before and after

`/tools/sole-trader-tax-calculator` is new, so there is no before. Pictures are of this branch's source rendered in Chromium on the live site's own shell, stylesheets and fonts.

At 1440, 390 and 320 pixels wide, with every drawer open and one entry in error, nothing scrolls sideways. The landing tray of fourteen fills its rows at 1440, 1060, 700 and 390. Not checked: Safari, a real phone, a screen reader and paper print.

| Phone, 390px | Desktop, 1440px |
| --- | --- |
| [First screen](assets/evidence/sole-trader-tax-calculator/phone-first.webp) | [First screen](assets/evidence/sole-trader-tax-calculator/desktop-first.webp) |
| [Whole tool, every drawer open](assets/evidence/sole-trader-tax-calculator/phone-open.webp) | [Whole tool](assets/evidence/sole-trader-tax-calculator/desktop-tool.webp) |
| [The answer](assets/evidence/sole-trader-tax-calculator/phone-answer.webp) | |
