# Setting up the two tax calculators, 27 December 2026

A second pass over the [pay calculator](2026-12-27-pay-calculator.md) and the [sole trader tax calculator](2026-12-27-sole-trader-tax-calculator.md): easier to set up, and closer to the desk calculator Instrument is named for. No rate, sum or total changed.

## Baseline

Both pages at `1584614` on this branch, used at 390 and 1440 pixels wide as three people:

| Person | What got in the way |
| --- | --- |
| A casual paid by the hour | "Your pay" held 90,000, so choosing "an hour" answered for $90,000 an hour. Weeks without pay sat inside a closed row called Hours and leave |
| Someone on a salary with a study loan, weighing up an offer | "Compare with another pay" changed only its own label. They had to work out that the next step was back up the page |
| A sole trader registered for GST, with a wage | The wage was one of seven closed rows that all said None |

Everyone also had to delete the example figure before typing, and iPhones zoom in on fields with text under 16px.

## Options for the setup

| Option | How it works | Trade-off |
| --- | --- | --- |
| A. A few questions first | One question a screen, then the answer | Easy the first time, slow every time after, and it hides the answer |
| B. Ready-made examples | "Casual in hospitality", "Tradie with a ute" | Quick, but it puts invented figures in people's mouths |
| **C. A key pad (chosen)** | Every option is a key you can see. A lit key is in the answer and says what it holds | Twelve keys take a moment to read once |

C, because the answer stays on screen, nothing is hidden, and it's how the rest of tammy already behaves.

## What changed

- **Kinds of pay.** Salary, part time, hourly and daily each ask only for what they need. The example, or a figure that can't be right for the new period, becomes the same pay in that period. Going back returns the figure that was typed.
- **The key pad** replaces the closed rows. Pressing a key opens its fields under its own row with the first one ready to type in. **Done** closes it and **Clear** puts it back to nothing.
- **Comparing** keeps the pay and goes straight to the amount.
- **Fields** pick up their whole figure when tapped, and settle `90k` as `90,000`. Text in them is 16px on phones and tablets.
- **One instrument.** A single body holds the fields, display and keys. The working comes out of it on one printed tape, in place of up to seven white cards.
- **The display** lists what the answer counts along its top edge. On a phone the answer stays at the bottom edge for as long as you're setting up.

Each lit key has the same small orange square as the current section in the app's own navigation. The orange action key is still the only one on the pay page.

Motion is a panel settling into place over 260ms, a lamp coming on over 240ms, and the dollar bar as before. Amounts never animate, and reduced motion turns all of it off.

## Checks

- Every existing test passes. One assertion follows the new wording of the overtime key; none about a figure changed. Seven tests are new.
- 1,500 mixed forms for each calculator gave the same figures, link and spreadsheet before and after.
- In Chromium at 1440, 390 and 320 pixels wide nothing scrolls sideways.
- Not checked: Safari, a real phone, a screen reader and paper print.

## Before and after

The branch's source rendered in Chromium on the live site's own shell, stylesheets and fonts, with the same figures in each pair.

| | Before | After |
| --- | --- | --- |
| Pay, 1440px | [Before](assets/evidence/tax-calculators-setup/pay-desktop-before.webp) | [After](assets/evidence/tax-calculators-setup/pay-desktop-after.webp) |
| Pay, 390px | [Before](assets/evidence/tax-calculators-setup/pay-phone-before.webp) | [After](assets/evidence/tax-calculators-setup/pay-phone-after.webp) |
| Sole trader, 1440px | [Before](assets/evidence/tax-calculators-setup/sole-desktop-before.webp) | [After](assets/evidence/tax-calculators-setup/sole-desktop-after.webp) |
| Sole trader, 390px | [Before](assets/evidence/tax-calculators-setup/sole-phone-before.webp) | [After](assets/evidence/tax-calculators-setup/sole-phone-after.webp) |

[Comparing two pays](assets/evidence/tax-calculators-setup/pay-compare.webp), [a key open on a phone](assets/evidence/tax-calculators-setup/sole-phone-key.webp) and [the printed tape](assets/evidence/tax-calculators-setup/tape.webp) are new.
