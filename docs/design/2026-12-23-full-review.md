# Full product review, 23 December 2026

A review of every view of the public site, the web app and the desktop app against the Instrument system, with fixes. It carries the accepted direction forward: one graphite and paper palette, one orange key per screen, Geist for words and Geist Mono for figures. It adds no product or accounting capability.

## Before and after

Left is master `0ed8a4e`, right is this branch at `d78994c`. Both are local builds with the same sample data at 1440px, or 390px for the phone pairs. The desktop pairs are the renderer in a browser with a mocked core, not the packaged Mac app.

| Site | Web app | Desktop app | Phone |
|---|---|---|---|
| [Landing](assets/evidence/full-review/site-landing.webp) | [Overview](assets/evidence/full-review/web-overview.webp) | [Overview](assets/evidence/full-review/desktop-overview.webp) | [Landing](assets/evidence/full-review/phone-landing.webp) |
| [Tools hub](assets/evidence/full-review/site-tools-hub.webp) | [Banking](assets/evidence/full-review/web-banking.webp) | [Documents](assets/evidence/full-review/desktop-documents.webp) | [GST calculator](assets/evidence/full-review/phone-gst-calculator.webp) |
| [GST calculator](assets/evidence/full-review/site-gst-calculator.webp) | [GST & BAS](assets/evidence/full-review/web-gst-bas.webp) | [BAS preparation](assets/evidence/full-review/desktop-bas.webp) | [Journal article](assets/evidence/full-review/phone-journal-article.webp) |
| [Invoice generator](assets/evidence/full-review/site-invoice-generator.webp) | | [Trial balance](assets/evidence/full-review/desktop-trial-balance.webp) | [Banking](assets/evidence/full-review/phone-banking.webp) |
| [Journal](assets/evidence/full-review/site-journal.webp) | | | |

## Findings

Every view was opened as a real page built from master `0ed8a4e`: 36 site pages (desktop and phone), 9 web app screens and 13 desktop app screens (full, empty, loading, error, signed-out or locked). An automated accessibility check ran on all of them.
Rank 1 = hurts someone using it now. Rank 2 = looks wrong or slows them down. Rank 3 = polish.
"Fixed" means the change is in the draft PR.

### Public site

| # | Rank | View | What falls short | What to do | Fixed |
|---|---|---|---|---|---|
| S1 | 1 | Five Journal articles, phone | Page slides sideways (485 to 620px wide on a 390px phone) | Keep tables inside their own scroll area | Yes |
| S2 | 1 | Invoice generator | Shows "lines[0].description: is required" before you type anything | Plain-word errors, only after you press Download | Yes |
| S3 | 1 | All 12 tools | The tool starts about 500px down, under a headline that doesn't name it | Tool name first, calculator at the top | Yes |
| S4 | 1 | Landing, last band | Still shows the old two-leaf logo, very large | Replace with the current key mark | Yes |
| S5 | 1 | Landing, phone | 25,600px long; the workflow alone is 4,400px; amounts run into each other | Swipe row for steps, fix columns | Yes. The live page already swipes on touch phones, so the length was overstated; the running-together amounts are fixed |
| S6 | 1 | Invoice download, guide buttons | White on orange text is too faint (3.1:1) | Graphite text on orange | Yes |
| S7 | 1 | 13 pages with wide tables | Can't be scrolled from the keyboard | Make the scroll area focusable | Yes |
| S8 | 2 | Support, Privacy | Headings fall back to Times; the irreversible "remove data" steps have no numbers | Site type, numbered steps | Yes |
| S9 | 2 | Cash forecast, BAS workpaper, due date | Dates shown as 2026-10-28 | 28 Oct 2026 | Yes |
| S10 | 2 | Landing hero | No orange key, so no clear first action; app windows show an old green look | One orange key; windows match the real app | Yes |
| S11 | 2 | Tool result panels | Old mint and olive colours, crowded labels, uneven controls | Graphite result display like a desk calculator | Yes |
| S12 | 2 | Quote generator | Laid out differently from the invoice generator | Same layout and controls | Yes |
| S13 | 2 | Tools hub | Sections with one tool leave two thirds of the row blank; two sets of filters | Dense list by category | Yes |
| S14 | 2 | Header, content, footer | Left edges sit at 56, 88 and 120px | One edge for header and content (footer is a separate task) | Yes, footer included |
| S15 | 2 | Journal index and articles | "At a glance$5,900" and phone contents links run together; three articles have no picture | Spacing; pictures | Yes, three pictures added |
| S16 | 2 | Invoice ageing article | Amounts in the drawing don't match the article | Redraw or correct | Yes, redrawn from the article figures |
| S17 | 3 | Landing, BAS band | Off-palette yellow band; big mono figures with an odd gap | Neutral ground, Geist figures | Yes |
| S18 | 3 | Two calculators, tools hub | Heading order and link names confuse screen readers | Fix order and names | Yes |

### Web app

| # | Rank | View | What falls short | What to do | Fixed |
|---|---|---|---|---|---|
| W1 | 1 | Every screen | The icon on the selected menu item can't be seen | Light icon on the graphite key | Yes |
| W2 | 1 | Banking | Import form sits above the lines to match; "Match" opens a form at the bottom of the page | Lines first; match opens beside the line | Yes |
| W3 | 1 | Documents | Opens on a finished file, not the first that needs you; unread files show $0.00 | Open first needing review; "Not read yet" | Yes |
| W4 | 2 | GST and BAS | Four stacked amber notices before the figures | One notice, figures first | Yes |
| W5 | 2 | Overview | Same folder icon on every row; first-day steps shown for established books; three orange keys when empty | Right icons; hide steps once done; one key | Yes |
| W6 | 2 | Banking | Matched and Unmatched share one colour | Green for matched | Yes |
| W7 | 3 | Accounting | Two orange keys with a form open; $0.00 in every blank cell; total label in mono | One key, blanks, type | Yes |

### Desktop app

| # | Rank | View | What falls short | What to do | Fixed |
|---|---|---|---|---|---|
| D1 | 1 | Trial balance | Account names shown in capitals mono | Normal type | Yes |
| D2 | 1 | GST and BAS preparation | About 25 "unknown" boxes and raw ID and checksum fields; developer wording | Group, plain labels, IDs folded away | Yes |
| D3 | 1 | Unlock | Says you are setting up when you are signing back in | Unlock wording | Yes |
| D4 | 2 | Documents | "Reload" is a second orange key; two empty messages stacked; opens on a finished file; status cut off when narrow | One key, one message, first needing review | Yes |
| D5 | 2 | Overview | Old drawing, 2026-07-01 dates, four date boxes above the figure | Figure first, plain dates | Yes |
| D6 | 2 | All forms | Unavailable buttons are a washed-out orange; two chip shapes; two corner sizes | One set of controls | Yes |
| D7 | 2 | Empty states | Search icon and filler lines ("Your next clear step") | Say what's empty and the one next step | Yes |
| D8 | 2 | Invoices | White page and its own header style | Match the other screens | Yes |
| D9 | 3 | Settings | `private_company` shown raw; "Canonical ABN"; parent and child both selected | Plain labels, one selection | Mostly. Labels and selection fixed; the business type is a free-text field, so the raw value came from sample data |
| D10 | 3 | Audit journal | Search icon on every row; names confuse screen readers | Correct icon and names | Yes |

### Not changed on purpose
- Dark mode: the apps have one light theme and the design system leaves dark for a later pass.
- The words on the Mac app's BAS buttons that name a legal or record step (freeze, immutable) stay, because they describe what the button does.

## Checks

Run on a cloud Linux machine from a copy of the working tree, because `buf.build` is blocked there:

- Site: 145 tests, typecheck, lint, design-system, editorial and SEO checks pass. No accessibility violations on 36 pages at 390px.
- Web app: 19 tests and typecheck pass. No accessibility violations. Rendered at 1440, 820 and 390px.
- Desktop app: 1,370 of 1,371 tests pass. The other one needs the pinned Electron binary. `organisation-verification-form` failed once when two halves of the suite ran side by side, then passed four times alone and in the full run; this branch changes only wording and a class in that component.
- Footer: seen moving in Chromium with software WebGL at 390, 1440 and 1920px. The pause button stops it, and reduced motion shows the still with no canvas or button.

Not run: the macOS Playwright suite (its expected wording was updated here, unexecuted), Go and Buf checks, Safari, a real phone, a real graphics card, and a screen reader.
