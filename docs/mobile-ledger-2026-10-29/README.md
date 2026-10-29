# Phone transaction ledger — review draft

This PR is **not visually accepted**. Do not infer a 316px card height, zero overflow,
unchanged tablet pixels, or real-device compatibility from the source checks below.

## Conflicts found before editing

References are to production main `40b971a63db00f53095321407096196bbc840bbc`.

| File:line | Conflicting behavior | Treatment |
| --- | --- | --- |
| `app/styles/system/responsive.css:150–168` (especially 154–157) | Two-column identity cards; Date/Amount row 2, caption handling, 12px cell spacing | Retained: CA review also uses `identity-ledger`. Scoped phone overrides win only for TransactionTable. |
| `app/styles/system/responsive.css:353–369` (especially 355–366) | A second identity layout: Select/Date row 1, Amount row 3, Category row 4, Action row 6; hidden category confidence | Retained shared rules. TransactionTable gets named areas and restores its category confidence chip on phones. |
| `app/styles/system/responsive.css:370–372` | Transaction-specific description row 2, narration row 4, category row 5 | Removed from the <=920px block and retained only at 661–920px. Thus phone-only dead positions are removed without changing tablet positions. |
| `app/styles/route-refinements.css:79–95,107` | Caption/value cell grids, dividers, cell padding, left amount alignment | Shared rules retained. |
| `app/styles/mobile-hardening.css:42–56,74–78` | Block cards, caption grids, important cell sizing/dividers/alignment | Shared rules retained. |
| `app/styles/typography-motion.css:101–102,119–122` | Caption/body fonts, chip wrapping and control sizing | Shared rules retained. |
| `app/styles/workspace-design.css:128–134` | Ledger widths, cell padding, phone amount alignment | Shared rules retained. |
| `app/styles/system/components.css:256–262` | Wide description/narration cells and dark 14px original narration | Desktop rules retained; new final phone import scopes its overrides. |

Only `TransactionTable` has `transaction-ledger`. CA review has `identity-ledger`
without that class; admin/planning tables use generic mobile cards. None of their
selectors or declarations was removed. This is source-scope evidence, not a passed
390px rendering comparison.

## CSS and markup changes

- Final `mobile-ledger.css` import after `india.css`; all new declarations are inside
  `max-width:660px`. Named areas give date/amount, description, narration, category,
  and selection/action rows. Cell captions are hidden only for this table.
- Increased selector specificity replaces most supplied `!important` declarations.
  Important flags remain only for cell padding/border/min-width/width and amount
  alignment, which earlier shared rules already declare important.
- Header is now `Action`, matching its existing `data-label` and selectors.
- Unique React IDs connect each cell's `headers` to its retained `scope=col` header.
- Original narration remains full text in the DOM, clamped visually to two lines.
  Nonempty narration is focusable so focus/press can expand it; missing narration
  retains the quiet dash and does not create a useless tab stop. Payee details
  remain a collapsed native details element.
- Data fetching, props, mutation/save handlers and financial formatting are unchanged.

## Accessibility and differences from the supplied fixture

The real component includes `TransactionAccounting` ("Match or split") beneath
Amount for every editable row, including personal mode. It remains present and
may increase card height compared with a fixture that omits it. Review rationale
notes can also increase height; no measured height claim is made.

Checkbox stays first in DOM/tab order although visually in the footer, as the
prompt explicitly permits. The retained sequence is Select → Payee details →
Narration → Category → Match or split → Action. Moving Amount visually to the top
also moves its accounting disclosure visually; that retained focus-order exception
must be assessed in the pending browser run. No positive tabindex is used.

Token contrast calculated with WCAG relative luminance: muted `#6b7069` on white
**5.06:1**, credit `#285b35` on white **7.96:1**, warning text `#6b4b08` on warning
background `#f4e8c8` **6.54:1**. These are token calculations, not a rendered-page
contrast/assistive-technology audit.

## Visual run blocked

Playwright is installed, but both its default headless-shell and full Chromium paths
are absent. No executable was found in the workspace/runtime/system paths. Per the
request, no `playwright install` or browser download was run. Connected Chrome
cannot reach the workspace's localhost fixture. Browser policy disallows `data:`
fixture URLs. An isolated synthetic HTTPS preview on the existing Vercel project
was rejected by automatic approval review because exporting the repository-derived
bundle/font to that destination had not been explicitly authorized. No preview
was created and no blocked route was worked around.

There are therefore **no before/after screenshots or passed browser assertions**.
All requested widths (320/360/390/430/768), shared-page comparisons, 44px rendered
control bounds, focus navigation, text intersections, narration expansion and
horizontal-overflow assertions remain pending. Real iOS Safari and Android Chrome
are also unverified.

## Reproduction once Chromium is available

`MOBILE_LEDGER_BASE=40b971a63db00f53095321407096196bbc840bbc node scripts/testing/capture-mobile-ledger.cjs before`, then
`node scripts/testing/capture-mobile-ledger.cjs after` on this branch. The before
run reads baseline app/lib source and CSS directly from Git without changing the
worktree. Set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to an existing Chromium executable if its
location differs from Playwright's default. The harness compiles the real component
and dependencies with the installed Next webpack/TypeScript tooling, loads the real
CSS import order and licensed local font, and uses synthetic rows/local mock API
responses only. It does not call production or install software.

The fixture covers credit/debit, 240+ unbroken narration characters, missing
narration, differing value date, payee warning, category review/rationale, readonly,
CA accounting, selected and empty states. Shared synthetic CA/admin/planning tables
provide comparison controls. Their screenshots would be faithful fixture evidence,
not proof that every live route or real device was tested.

## Completed local checks

See [test-output.txt](test-output.txt): all 24 existing `test:*` scripts,
`npm run typecheck`, zero-warning lint and the complete `npm run build` pass on
Node 22.23.4. The new SSR test verifies column associations, Action consistency,
keyboard narration access, collapsed payee details, read-only and empty markup.
The real-component fixture bundle also compiles. These results do not replace
the blocked browser run.
