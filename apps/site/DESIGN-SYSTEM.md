# Tammy public design system

Tammy’s [Instrument identity](../../DESIGN.md) is a desk calculator for the books: graphite on paper-white, one orange key per screen, Geist for words and Geist Mono for every figure. Preserve the four-key mark, flat panels with a 1px rule, keycap buttons and readable tabular figures. The public site introduces the Mac application; its tools are independent browser utilities. The Journal is a reading surface. [PRODUCT.md](../../PRODUCT.md) indexes current behaviour and boundaries: native Issue posts receivables, income and basis-aware GST; a browser PDF export does not issue a native invoice or post anything.

## Ownership and reuse

[`app/tokens.css`](app/tokens.css) is the canonical **public-site runtime** token owner. It implements the accepted palette, type families, radii, spacing rhythm and short-motion and spring tokens. [`globals.css`](app/globals.css) maps those tokens to Tailwind v4; [`design-system.css`](app/design-system.css) adapts Gamma, with the existing [`tools/gamma-theme.css`](app/tools/gamma-theme.css) scoped to the tool shell. The [`landing.css`](app/landing.css) and [`tools/tools.css`](app/tools/tools.css) `--l-*` / `--t-*` names are compatibility aliases, not separate palettes. [`instrument.css`](app/instrument.css) loads last and carries the Instrument core tokens (`--bg`, `--surface`, `--fg`, `--rule`, `--signal` and friends) plus the landing, tools and Journal overrides that the token remap alone cannot express. Desktop’s `apps/desktop/src/app/styles.css` remains its own implementation. No browser control migration adds a desktop capability.

The root [DESIGN.md frontmatter](../../DESIGN.md) records durable primitive values; [`.impeccable/design.json`](../../.impeccable/design.json) adds display metadata, motion, responsive rules and standalone component specimens. The sidecar is documentation, not an alternative runtime theme. Its generated tonal ramps are inspection aids, not approved UI colours.

| Role | Runtime token | Use |
| --- | --- | --- |
| Canvas | `--tammy-canvas` · #F4F4F1 | Page background |
| Paper | `--tammy-paper` · #FFFFFF | Inputs and working surfaces |
| Graphite ink | `--tammy-ink` · #1B1C1E | Readable content, headings, selected states |
| Primary (graphite) | `--tammy-forest` · #1B1C1E | Secondary keys, focus, selected navigation |
| Primary deep | `--tammy-forest-deep` · #2E3033 | Hover on graphite keys |
| Signal | `--tammy-signal` · #FF5A1F (edge #B83C0F, ink #C2410C) | The one orange key per screen; links and accents use the ink |
| Secondary text | `--tammy-muted` · #5E6166 | Descriptions and metadata |
| Rule | `--tammy-rule` · #D9DAD6 | Non-interactive separation |
| Field border | `--tammy-field-border` · #84878C | Discoverable input boundaries |
| Positive surface | `--tammy-sage` · #E3F1E8 | Reconciled and posted states |
| Chrome | `--tammy-oat` · #ECECE8 | Window bars, rails, muted surfaces |
| Warning | `--tammy-warning` · #7A4A00 | Draft/unmatched labels with text |
| Warning surface | `--tammy-warning-soft` · #FFF0D6 | Background for warning record labels |
| Danger | `--tammy-danger` · #B42318 | Validation/destructive intent |
| Apricot / butter | `--tammy-apricot` · #D9DAD6 / `--tammy-butter` · #FFF0D6 | Kept as aliases for the landing trace and teaching marks; never body text |

Chip/control/panel radii are 2/4/8px. Type is Geist for controls, records and headings, and Geist Mono for figures, IDs and the 11px uppercase labels; both are self-hosted under the SIL OFL in `public/fonts`. Financial data uses tabular numerals. Never tween or count up an amount: a figure appears whole at its final value and may be replaced whole when an input changes. The row, pill, rule or highlight around it may move. Space follows the existing 4/8/12/16/24/32/48/64px rhythm.

The public hierarchy is surface-specific: the shared wordmark is the four-key mark and tammy set as one 24px-high SVG; tools body copy is 16px/1.5; shared fields/actions are 14px, and static record labels are 12px/1.5. Tools-directory headings use `clamp(42px, 5vw, 68px)` and the landing statement heading uses `clamp(3.25rem, 1.4rem + 6.9vw, 7.75rem)` and its section headings `clamp(2.25rem, 1.3rem + 3.6vw, 4.25rem)` before its responsive overrides. These editorial sizes do not replace the native app's compact type scale.

| Capability | Canonical owner | Contract |
| --- | --- | --- |
| Public brand | `components/site-brand.tsx` | One labelled home link and four-key wordmark across landing, tools, guides and Journal |
| Buttons | `components/ui/button.tsx` | Native button; emphasis variants; busy disables repeat actions and preserves dimensions |
| Fields | `components/ui/input.tsx`, `select.tsx`, `label.tsx` | Native semantics; shared field border, paper background, control radius, forest focus and disabled state; Input also maps `aria-invalid` to danger |
| Single choice | Existing Gamma `SegmentedControl` | Native radio group, controlled state, keyboard arrows, 44px faces, reduced motion |
| Record labels | `components/accounting-status.tsx` | Draft, Reviewed, Posted, Not matched and Issued stay distinct; static labels do not announce a mutation |
| Search recovery | `ToolLibrary`, Gamma `EmptyState` | Immediate local filtering; Clear preserves category and restores input focus; Show all resets both |
| Site navigation | `SiteHeader` (via `ToolsShell` and `LandingHeader`), `lib/site-nav.ts` | One header on every route with five places (Tammy for Mac, Free tools, Guides, Journal, Support); the current place is `aria-current=location` or `page`. A section bar lists that place's own chapters (landing anchors, tool categories, help pages). Breadcrumbs read Home / section / group / page. The footer groups come from the same map. Existing URLs are kept; Journal stays at `/blog` |
| Scrollbars | `globals.css` | Global visible track/thumb tokens, engine fallback, forced-colours override |
| Document preview tables | `tools/tools.css`, invoice/quote generators | 12px tabular figures; labelled keyboard-scroll region; unit ex GST agrees with the PDF; document totals stay outside the region |
| Financial calculations | Existing domain helpers / `@tammy/invoices` | Integer AUD cents and validated tax rules; no logic in the theme |

Native select and date popups remain platform-owned. This pass does not replace existing financial validation, document lifecycle or storage contracts. Search contains no business records, uses no requests and stays local to the current catalogue visit. Existing loading/error/export handling remains authoritative.

Shared `Input` and `Select` use `border-input`, mapped by `globals.css` to `--tammy-field-border`. The legacy `.tools-field > :is(input,select,textarea)` wrapper now uses that same token and `--tammy-radius-control`, while retaining its existing 45px minimum height and 15px field type. Shared primitives retain a 44px minimum target. Their base focus outline is 2px with a 2px offset; the tools shell applies its existing 3px outline/3px offset. The directory search uses a 2px wrapper `:focus-within` outline so focus does not double up. Validation messages remain the responsibility of the tool and its domain model.

`AccountingStatus` uses text as well as colour: Draft and Not matched use warning material, Reviewed stays neutral, and Posted and Issued use sage/forest. Shared colour does not merge these five meanings. It is a static span, with no live-region or mutation semantics. Gamma choice controls retain native radio inputs and their labels; the tools adapter makes their faces 44px and lays a full-width choice group into two columns below 640px. Keep Gamma provenance and behaviour intact.

## Layout and art direction

Invoice and quote previews use a shared 440px minimum line-item table inside a named, focusable horizontal scroll region. The paper's container width controls the scroll cue below 440px, including narrow desktop columns. Keep figures at 12px rather than shrinking them on mobile. The `Unit ex GST` column displays the validated unit price; quantity, line GST and line total remain separate. Subtotal/GST/document total stay outside the scrolling area. These rules affect browser previews only; PDF templates, tax arithmetic and print geometry retain their own contracts.

Document editors are native fieldsets that remain disabled while their browser code loads. `useBrowserReady` preserves the same disabled state during server rendering and the first hydration render, then enables the controls when React can retain input. The small existing locality label reads “Preparing form…” while loading, with `aria-busy` on the fieldset and a no-JavaScript explanation. Keep document data and export handling in the existing generators; the readiness hook stores no business data and changes no calculation.

The cash-flow planner protects entered work before loading sample figures. An edited opening balance or any movement opens a small inline native fieldset beside the sample action; untouched planners load the sample directly. The confirmation names what will be replaced, focuses **Keep my forecast** first, supports Escape on either decision, and returns focus to the sample action when dismissed or accepted. Further edits dismiss the pending confirmation. **Replace with sample** uses the shared destructive Button; it retains the chosen start date and explicitly replaces only the current figures. This is local input protection, not automatic saving, undo, a ledger action or a new forecast model.

Cash-forecast summary figures sit in the shared graphite result display: Lowest closing on its own row, then Week 12 cash and Cash out side by side. Amounts stay complete AUD text with a sign and two decimal places. When one can't fit on a line it breaks after a grouping comma, never inside a figure; do not abbreviate, clip or insert hidden characters. Test the rendered amounts at the supported 150-movement limit, including enlarged text, not only page overflow.

The weekly cash table keeps its readable 560px minimum width inside a named, keyboard-focusable scroll region. Show and describe its scrolling cue only when the rendered table actually overflows; observe both the region and the table, because large valid amounts can widen columns beyond that minimum. Keep the explanatory note outside the scrolling area, associated with the table, so it is readable without scrolling; the table keeps a short caption for screen readers. Do not shrink financial type to avoid scrolling.

Forecast movement fields also stack below `sm`, giving the native date and Direction controls enough space for the complete selected values, including `Receipt (+)` and `Payment (−)`. At wider sizes those two controls share a row; description and amount retain the full row. Preserve native selection, keyboard order, readable type and 44px targets. Inspect both selected labels and the full date at 320px and 390px; absence of page overflow alone does not establish that their contents fit.

A visitor to `/tools` should see search, task filters and real choices in the first desktop viewport. The directory’s compound selectors deliberately outrank generic guide-card and hero rules independent of stylesheet load order. Search precedes filters in reading and keyboard order. Keep all fourteen tools, their summaries and their specific limitations.

The tools shell is at most 1248px with 32px gutters. The directory uses three columns, moves controls into one column and results into two below 1100px, then one result column below 760px. These are public layout rules, not replacements for the desktop's 1120px workspace and navigation breakpoints. Warm material changes and fine rules provide most depth; the shared Card primitive retains its small inherited shadow, while calculator work surfaces explicitly remove it. Invoice-paper shadows and page geometry remain local.

The landing is the feature-led introduction: illustrative app windows, working browser instruments and the tray of fourteen tools, all labelled synthetic HTML. It uses no generated raster art. The calculator still life appears on /tools only; the receipt/ledger illustration is not used on any page. Use small responsive WebP assets and explicit dimensions. Hide the non-essential tools-header art at narrow widths. Do not put illustration behind records, or turn generated UI into a product claim.

[Generated desktop/mobile study](../../docs/design/assets/soft-precision-tools-study.webp) is a critique aid, not an approved pixel comp, screenshot or source of tax rules. The implemented directory retains the real descriptions and complete categories that the study abbreviated. This is a code-led extension of established Soft Precision; no new seed or comp approval is claimed.

## Local component reference

From the repository root, using the pinned toolchain:

```sh
pnpm --dir apps/site build
node apps/site/scripts/design-system-preview.mjs
```

Open [`output/design-system/index.html`](../../output/design-system/index.html). [`design-system/preview.tsx`](design-system/preview.tsx) imports the actual SiteBrand, AccountingStatus, Button, Input, Label, Select, Gamma SegmentedControl and GammaEmptyState components. The generator bundles them with production CSS locally, including native fields, Gamma selection, error, disabled and pending states. It is not an application route, is not linked from the public site and performs no financial action. Its Download PDF control only demonstrates pending state; Reset example restores it. The examples are synthetic. Regenerate after source/CSS changes before treating the local output as current.

```sh
node apps/site/scripts/check-design-system.mjs
pnpm --dir apps/site typecheck
pnpm --dir apps/site lint
pnpm --dir apps/site test
```

The token check compares all fifteen palette roles in the root contract to runtime tokens and verifies landing/tools aliases. It does not cover every field selector, typography, motion, contrast, keyboard operation or layout. Use real desktop/narrow captures, focus/error/recovery checks, reduced motion and repeated PDF downloads for release acceptance. These commands are a verification recipe, not a claim they ran here; no native tests were executed by this design pass.

## Remaining migration boundary

Older invoice/quote/Journal CSS still has local geometry, illustrative colours and some legacy actions. Shared Input/Select and the legacy tools-field token bridge are migrated; that does not mean every workflow now uses shared React primitives. Do not normalize paper exports, table geometry or tax rules merely to obtain a clean grep. Existing eyebrow styles, glyph arrows and isolated decorative tints are not adopted as reusable rules by the sidecar. This pass consolidates the shared palette, chrome and touched controls; it does not claim a native desktop restyle, publication, full palette migration or assistive-technology certification.
