# Compact phone transaction ledger

## Conflicts found before editing

References are to production main `40b971a63db00f53095321407096196bbc840bbc`.

| File:line | Conflicting behavior | Treatment |
| --- | --- | --- |
| `app/styles/system/responsive.css:150–168` (especially 154–157) | Two-column identity cards; Date/Amount row 2, caption handling, 12px cell spacing | Retained: CA review also uses `identity-ledger`. Scoped phone overrides win only for TransactionTable. |
| `app/styles/system/responsive.css:353–369` (especially 355–366) | A second identity layout: Select/Date row 1, Amount row 3, Category row 4, Action row 6; hidden category confidence | Retained shared rules. TransactionTable gets named areas and restores its category confidence chip on phones. |
| `app/styles/system/responsive.css:370–372` | Transaction-specific description row 2, narration row 4, category row 5 | Removed the three phone-only transaction rules. In this checkout the containing media query is <=660px, not <=920px; nothing was added at tablet widths. |
| `app/styles/route-refinements.css:79–95,107` | Caption/value cell grids, dividers, cell padding, left amount alignment | Shared rules retained. |
| `app/styles/mobile-hardening.css:42–56,74–78` | Block cards, caption grids, important cell sizing/dividers/alignment | Shared rules retained. |
| `app/styles/typography-motion.css:101–102,119–122` | Caption/body fonts, chip wrapping and control sizing | Shared rules retained. |
| `app/styles/workspace-design.css:128–134` | Ledger widths, cell padding, phone amount alignment | Shared rules retained. |
| `app/styles/system/components.css:256–262` | Wide description/narration cells and dark 14px original narration | Desktop rules retained; new final phone import scopes its overrides. |

Only `TransactionTable` has `transaction-ledger`. CA review has `identity-ledger`
without that class; admin/planning tables use generic mobile cards. None of their
selectors or declarations was removed. The before/after shared-table fixture comparison at 390px is identical (see shared-comparison.json).

## CSS and markup

The final import after `india.css` owns only `.transaction-ledger` phone cards.
Named grid areas place date/amount first, then description, narration, category,
and checkbox/accounting/action. Match or split is rendered by the real component
for every editable personal and CA row; it sits in the footer when collapsed and
opens into a full-width row. This differs from the supplied seven-row example.

The category confidence/review chip remains visible. Its longer rationale is
available inside the collapsed Payee and review details on phones. Nonempty bank
narration is a native details/summary disclosure with a 44px target, clamped to two
12px lines until tapped or focused. Missing narration retains a quiet dash.

Separate CSS-switched text presentations preserve the original desktop amount
and narration structure; only one presentation is displayed/exposed at a time.
No interactive control is duplicated. Amount/direction formatting expressions,
props, data fetching, saving and other mutation handlers are unchanged.

Only the three transaction-specific mobile positions at original lines 370–372
were deleted. The enclosing query is actually <=660px. Shared identity rules at
154–157 and 355–366 cannot safely be removed: CA review uses them. No generic
mobile-card-table rule changed. Important flags are limited to cell padding,
border, min-width, width and amount alignment already forced upstream.

## Chromium visual acceptance

The fixture compiles the real TransactionTable and dependencies, real stylesheet
import order and local Jakarta font. All rows and API responses are synthetic.
The user approved an isolated HTTPS staging preview because the connected Chrome
cannot access workspace localhost. No Chromium was installed or downloaded.

| Width | Before credit / long debit / missing (px) | After (px) | Page scrollWidth |
| --- | --- | --- | --- |
| 320 | 583 / 913 / 560 | 347 / 368 / 321 | 310 |
| 360 | 583 / 890 / 560 | 329 / 329 / 303 | 350 |
| 390 | 583 / 847 / 560 | 329 / 329 / 303 | 381 |
| 430 | 583 / 786 / 522 | 329 / 329 / 303 | 421 |
| 768 | 138 / 287 / 138 | 138 / 287 / 138 | 758 |

The supplied 567px baseline differs with this real-component synthetic fixture.
At 360–430px populated cards meet the approximate 310–330px goal; at 320px wrapping
increases height. Every requested viewport passes scrollWidth <= innerWidth.
Stored cell rectangles have no pairwise intersections on phones; visible control
heights are >=44px. Expanded CA allocation controls are also >=44px and fit the
page. The 240-character unbroken narration wraps and expands without overflow.
Credit, debit, missing narration, differing value date, payee warning, category
review/rationale, selected, readonly, empty and CA workspace states were exercised.
Read-only has no checkbox/accounting controls and displays View only.

Shared CA/admin/planning table fixtures have identical geometry, captions, fonts,
padding and display styles at 390px (shared-comparison.json). Desktop cell geometry,
fonts and padding match exactly at 1280px (desktop-comparison.json), and the 768px
row geometry matches the baseline. The requested header text changes from Actions
to Action. These are fixture comparisons, not screenshots of authenticated live
CA/admin/planning routes.

### Screenshots

| Width | Before | After |
| --- | --- | --- |
| 320 | [before](before-320.jpg) | [after](after-320.jpg) |
| 360 | [before](before-360.jpg) | [after](after-360.jpg) |
| 390 | [before](before-390.jpg) | [after](after-390.jpg) |
| 430 | [before](before-430.jpg) | [after](after-430.jpg) |
| 768 | [before](before-768.jpg) | [after](after-768.jpg) |

Additional captures: [selected / focused narration](after-selected-390.jpg), [readonly](after-readonly-390.jpg), [CA](after-ca-390.jpg),
[expanded allocation](after-ca-expanded-390.jpg), [empty](after-empty-390.jpg),
[shared before](before-shared-390.jpg), [shared after](after-shared-390.jpg).
Screenshots show a 900px viewport; DOM measurements cover all fixture rows.

## Accessibility and limitations

Unique useId-based th IDs and td headers retain native column context after
visual captions are hidden; the Chromium accessibility snapshot retains column
headers and cells. The Action header matches its unchanged data-label selector.
Checkbox remains first in DOM/tab order although visually in the footer, as
explicitly permitted. Tab from it reaches Payee and review details; then narration,
category, Match or split and Action follow DOM order. No positive tabindex is used.
Narration can be expanded with native summary activation or keyboard focus.

Rendered phone muted RGB(107,112,105) on white gives 5.06:1 contrast; credit
RGB(40,91,53) gives 7.96:1; warning text #6b4b08 on #f4e8c8 gives 6.54:1.

Tested with connected Chrome/Chromium emulation through Playwright-style locators,
DOM geometry and screenshots. Real iOS Safari, Android Chrome and a screen-reader
application were not tested. The local standalone Playwright harness cannot launch
in this container because its browser executable is absent; no playwright install
was run. Reproduction with an existing executable: set
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, then run
`MOBILE_LEDGER_BASE=40b971a63db00f53095321407096196bbc840bbc node scripts/testing/capture-mobile-ledger.cjs before`
and `node scripts/testing/capture-mobile-ledger.cjs after`.

## Release checks

All 24 existing test:* scripts, typecheck, zero-warning lint and the full production
build pass on Node 22.23.4. See [full output](test-output.txt) and
[test-results.json](test-results.json). Existing npm proxy/experimental-runtime
notices remain; there are no new ESLint warnings. GitHub paid CI was not required
or purchased, per the owner's instruction; these are local release checks.
