---
version: beta
name: Tammy Instrument
description: Local accounting with the feel of a desk calculator. Graphite and one orange key.
colors:
  primary: '#1B1C1E'
  primary-deep: '#2E3033'
  background: '#F4F4F1'
  surface: '#FFFFFF'
  foreground: '#1B1C1E'
  muted: '#ECECE8'
  muted-foreground: '#5E6166'
  border: '#D9DAD6'
  field-border: '#84878C'
  success-soft: '#E3F1E8'
  warning: '#7A4A00'
  warning-soft: '#FFF0D6'
  danger: '#B42318'
  apricot: '#D9DAD6'
  butter: '#FFF0D6'
  signal: '#FF5A1F'
  signal-edge: '#B83C0F'
  signal-ink: '#C2410C'
typography:
  sans:
    fontFamily: 'Geist, system-ui, -apple-system, Segoe UI, sans-serif'
  serif:
    fontFamily: 'Geist, system-ui, -apple-system, Segoe UI, sans-serif'
  mono:
    fontFamily: 'Geist Mono, ui-monospace, Menlo, Consolas, monospace'
rounded:
  chip: '2px'
  control: '4px'
  card: '8px'
  arrival: '8px'
spacing:
  page-max: '1120px'
  page-padding: '32px'
components:
  button: {}
  card: {}
  navigation: {}
  field: {}
  table: {}
---

# Tammy Design System

## Overview

**Creative North Star: "A desk calculator for your books."** Graphite keys, one orange
key, figures you can trust at a glance.

The Tammy design system (Instrument direction, 2026-12-16) is the visual reference. It
replaces Soft Precision; the dated sections below record earlier passes and keep their
behavioural rules, but their colours, serif type and large radii are superseded.

### Product context and register

Tammy serves Australian small businesses using a local desktop accounting workspace.
This is a product interface: readable records, explicit actions and trustworthy state
come first. English Australian dates and AUD financial values follow existing contracts.
[PRODUCT.md](PRODUCT.md) indexes current capabilities and boundaries;
docs/development/tech-state.md retains the detailed native record. Generated screens
cannot establish new financial or security behaviour.

Runtime token ownership is per surface: apps/desktop/src/app/styles.css owns desktop,
apps/web/src/styles.css owns the web app and apps/site/app/tokens.css owns the public
site. Each surface loads an `instrument.css` layer after its own stylesheet; that layer
holds the system's named tokens (`--bg`, `--surface`, `--fg`, `--signal` and so on) and
the shared component rules. Public adapters and their scope are recorded in
[apps/site/DESIGN-SYSTEM.md](apps/site/DESIGN-SYSTEM.md). Geist and Geist Mono are
self-hosted woff2 files under the SIL Open Font License; there is no external font request.

**Key Characteristics:**

- Graphite on warm-grey paper, one orange key per screen for the primary action.
- Geist for words; Geist Mono with tabular figures for every amount, code and column label.
- Flat panels with a 1px rule; keycap buttons with a pressed state; radii 2, 4 and 8.

## Colors

Warm-grey canvas (#F4F4F1), white panels, graphite text and graphite selection. Orange
(#FF5A1F) is the signal: the one primary action on a screen and the accent square on
the active navigation item. Text on orange is graphite, never white. Orange text uses
the darker signal ink (#C2410C). Positive, warning and danger states keep their own
surfaces and always carry a word as well as a colour. The app uses one light theme;
the design system's dark values are reserved for a later pass. Forced-colour mode
retains system-operable scrollbars.

**The One Key Rule.** A screen has at most one orange key. Secondary actions are
outlined; inverse (graphite) keys are for strong but non-primary actions.

**The Token Owner Rule.** Reuse each surface's runtime tokens through its adapters;
do not create a parallel palette in a component or route.

## Typography

Geist at 14px for body and controls, 600 weight for headings, with tight tracking on
display sizes (-0.03em to -0.045em). Column headers, eyebrows and local-status labels
use Geist Mono 11px uppercase with 0.06em tracking. Every amount uses Geist Mono with
tabular numerals, right aligned in columns, and totals sit on a rule. There is no serif.

## Layout

Spacing follows the 4/8/12/16/24/32/48/64px rhythm. Content has a 1120px maximum width
and 32px desktop padding, reduced to 16px on narrow windows. The navigation sidebar is
a sunken panel that becomes a labelled-accessible 64px icon rail below 900px. Complex
work panels stack below 1100px. Tables scroll within their own surface; forms and the
page retain natural vertical scrolling. Test 320, 390, 900 and 1440px widths.

## Elevation & Depth

Panels are flat with a 1px rule. Overlays and the entry card may use the raised or
overlay shadow. Keycaps use an inset bottom edge that flips when pressed. No gradients
or texture behind financial data.

## Shapes

Chips and record states use 2px corners, controls 4px, panels and sheets 8px. Keep hit
targets at least 44px for primary controls and navigation.

## Components

### Foundational visual states

Default, hover, pressed, visible focus, selected, disabled and pending states use shared
tokens. Focus is a 2px graphite outline with a 2px offset. Disabled actions retain a clear
label and native disabled behaviour. App-owned spinners show pending work; never animate
financial values. Do not claim successful persistence before a confirmed response.

### Buttons and actions

Reuse each surface's shared Button: orange keycap for the primary action, outlined white
for secondary actions, ghost for supporting navigation and a graphite key for strong
secondary actions. Preserve explicit action labels and pending disable gates. Cancel
closes local account/journal forms without writes.

### Navigation and data display

Keep the existing routes and primary navigation labels. The active navigation item is a
graphite key with white text and the orange accent square in its icon. The shell
describes a local workspace rather than inventing an organisation name or offering an
inert business switcher. A keyboard skip link targets the main content. Tables remain
semantic tables with aligned, unanimated financial data.

### Forms and overlays

Preserve current labelled native controls, native constraint validation, and server/domain
validation for this visual migration. Native select/date popups are intentionally owned by
the operating system. Replacing validation, secret-reveal semantics or financial mutation
contracts requires separate behaviour work. Errors preserve entered values.

### Iconography

Use the design system's icon set: 24px grid, 1.5px stroke, square caps, mitre joins.
Section icons carry a 3.5px accent square that shows, in orange, only on the active
navigation item. Each app has an `icons.tsx` module; its exports keep the names of the
Lucide icons they replaced so call sites keep their props. Labels remain present or
accessible when the rail collapses.

### Brand

The mark is four keys in a 2×2 grid with the top-right key in orange. The wordmark sets
the mark beside "tammy" in Geist. Use the shared `TammyMark`/`TammyWordmark` components
or the SVG files; never redraw them.

### Motion

Product UI uses short colour transitions and a restrained button press. Reduced motion disables
transitions and removes spinner animation; it never changes financial values. The public landing
page follows its own motion contract in apps/site/LANDING-PAGE.md: scenes render finished without
script or with reduced motion, a demonstration plays once or waits for a press, the bounce spring is reserved
for a status pill landing, nothing loops, and an amount is never tweened or counted up. The product
UI rules above still apply to the app.

### Content and data visualization

Use calm, specific language. Keep Suggested, Reviewed, Matched and Reconciled distinct.
GST remains Draft — not lodged. Local activity is not audit-chain verification. The
approved transparent paper-loop art appears only at arrival/completion, outside tables.

**The Record State Rule.** Labels describe the actual record state; a visual status
change is never evidence of posting, payment, reconciliation or lodgement.

## Do's and Don'ts

- Do reuse semantic tokens and shared controls across connected screens.
- Do verify real packaged screenshots with isolated synthetic data.
- Do preserve core authorization, amounts, tax rules and idempotency.
- Use planned reference screens only for capabilities now implemented and tested.
  Invoice editing and reporting are implemented; bank feeds and stock tracking remain planned.
- Don't add art to financial tables or copy generated financial examples as contracts.

## Review workspace uplift (2026-10-22)

Documents and Banking use a full-width working surface with an attached toolbar.
`components/review-workspace.tsx` owns the shared heading, local search, counted
status filters, loading/empty state and inline feedback. `styles.css` owns
`work-surface`, `work-table`, `work-input` and `work-eyebrow`; these reuse the
established palette and geometry. Filters operate on the explicitly labelled
loaded projection (up to 200), not the whole organisation.

Source text and review details sit below the document table in a two-column
workspace, stacking below 1050px. There is no original-file preview API. Reviewed
values are read-only and the confirmed protobuf response updates the record.
Banking keeps import and manual match review as non-modal inline forms with
normal document scrolling. The explicit reference records the user's review;
it does not imply a ledger/document link or automated matching.

The navigation groups existing routes into Workspace, Accounting and Activity.
The forest selected item and route context use the same shell at every route.
The compact rail retains accessible link names. Tables scroll horizontally inside
their surface at narrow widths; forms stack and retain full values.

## Completion of the approved screens (2026-10-23)

The October 22 pack remains the visual reference for connected features. Shared
`ScreenHeading` and `SurfaceHeading` components give working screens a consistent
hierarchy. Main content has a 1120px working width; tables own horizontal overflow,
while long forms and policy documents retain natural document scrolling. Navigation
uses pale forest selection with forest text, and shows the current business in the
route context. Financial data stays in readable sans and tabular numerals.

The same hierarchy and surfaces extend through purchase review, retained evidence,
invoice templates, reporting exports, RAM credentials and account security forms.
Metadata is at least 12px, narrative copy and inputs use 14px, and standard controls
retain a 44px target. `HorizontalScrollArea` owns named, focusable table regions so
read-only accounting and invoice tables can scroll with the keyboard at narrow widths.

`WorkspaceEntryLayout` applies boards 11 and 13 to workspace setup, recovery and
sign-in: a quiet introduction beside a clear form surface, with business and security
fields grouped by purpose. The two-column layout stacks on narrow windows. Secrets
are masked by default; new secrets get live format and confirmation feedback that
matches Core's Unicode policy. Current credentials keep their own sign-in semantics.

Privacy and support is a complete, readable policy with section navigation, sourced
from the same generated policy content as the public site. Settings uses a concise
summary and an in-app route to the full document. The ABN browser lookup is explicit
and uses the official register; checksum feedback is separate from registry evidence.
These interactions do not change financial, approval or SBR production capabilities.

## Public-site component standard (2026-11-05)

The public Tammy Tools/Journal site now uses **Tailwind CSS 4**, the existing
`apps/site/components.json` shadcn/ui configuration, shared React primitives
under `apps/site/components/ui/`, and selective vendoring of the owner's
**Gamma component catalogue**. The first Gamma component is its accessible
`SegmentedControl`, adapted to the site's tokens via
`apps/site/app/design-system.css`.

**Token authority remains this Soft Precision system**. Web components use
shadcn/Tailwind semantic aliases, Gamma components use a token bridge, and
accounting-domain rules retain their separate validated package source.
Do not introduce another CSS palette or recreate native form controls in each
free tool. Reference `apps/site/UI-COMPONENT-STANDARD.md` for source provenance,
implementation precedence, accessibility checks and adoption inventory.

The macOS desktop's `apps/desktop/src/app/styles.css` remains the canonical
desktop token implementation. A website control migration does not imply that
new desktop accounting or ATO features exist.

## Public system consolidation (2026-11-07)

`apps/site/app/tokens.css` now implements the accepted Soft Precision palette and
families for the public site. Tailwind and Gamma consume semantic adapters;
landing/tools variable names map to that owner. This resolves the earlier drift
between the public site's three similar palettes without changing the desktop
implementation. Public field borders use a stronger, separately named contrast
token. [Public design system](apps/site/DESIGN-SYSTEM.md) records the ownership map,
component contracts, migration limits and a locally generated interactive reference.

`SiteBrand` gives landing, tools and Journal one two-leaf mark and wordmark.
`AccountingStatus` preserves Draft, Reviewed, Posted, Not matched and Issued as
separate static labels. The GST calculator reuses the same Gamma native-radio
selector and shared input as other tools; tax arithmetic remains domain-owned.

Shared public `Input` and `Select`, plus the existing tools-field wrapper, now consume
the stronger field-border token and accepted control radius. Invoice/quote paper,
Journal geometry and remaining route-specific treatments stay local. The locally
generated `output/design-system/index.html` uses the actual React components and
production CSS; the JSON sidecar's standalone specimens are documentation companions.

This was a code-led extension of the established world. The generated
`docs/design/assets/soft-precision-tools-study.webp` is a critique study, not an
approved pixel comp. No new seed or comp approval is recorded by this pass, and it
adds no native capability, publication or native-test claim. Legacy eyebrow styles,
glyph arrows and hard-coded illustrative tints are not new reusable rules; they
remain outside this consolidation's scope.
