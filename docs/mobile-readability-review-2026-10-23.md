# Mobile readability review — 23 October 2026

## Findings and changes

- Crowded phone header → brand plus labelled Menu, with the account action in the hero → navigation has room at 320px.
- Long introductory copy and competing type sizes → concise introduction, 32px phone hero, 26px section headings and 16px/1.6 body → clearer reading hierarchy.
- Three-column transaction example → identity and date/category grouped, amount separate; 320px rows stack the amount → exact values remain readable.
- Tall, uneven workspace articles → content-led vertical stacks → paragraphs, lists and actions follow a predictable rhythm.
- Long FAQ wall → native expandable answers retaining all format/limit/international qualifications → questions can be scanned before opening detail.
- Dense footer legal columns → 14px links with 44px targets and one column below 500px → long policy names do not compete across narrow columns.
- Small signed-in supporting text and metric columns → 14px record cells, 13px labels/metric detail and full-width compact metric rows → values fit without shrinking forms below 16px.
- Repeated workflow boundary lines → one section boundary → removes an unnecessary blank ruled band.

Existing Plus Jakarta Sans, neutral/Ember identity, zero shadows, financial values, permissions, billing gates and importers are preserved.

## Verification

Preview `c4167e4b2fc887870ee0b861a766fdc5ca04bf9f` built successfully on Vercel, including the required prebuild checks. The temporary preview-only layout review page is removed from the release tree.

The browser has no viewport-resizing capability. Layout was inspected in real browser frames at explicit CSS widths, using static DOM snapshots with the built styles. Full homepage DOM included the hydrated footer. Signed-in Personal overview and CA clients used existing rendered production DOM with the new preview's global styles; their component markup is unchanged by this release. These checks validate CSS layout, not mobile application hydration or touch behavior.

- Homepage: 320, 390, 430, 768 and 1024px; no document overflow. Header, transactions, workflow/workspace sections, FAQ and footer visually inspected.
- Personal overview and CA client directory: 320, 390 and 430px; no document/cell overflow. Overview detail 13px, record values 14px, form inputs 16px and 46px high in the directory snapshot.
- Sign in and sign up: 320 and 390px; no overflow; labelled 16px, 48px inputs. No credentials entered or agreements accepted.
- Pricing: 320, 390 and 768px; no document or plan-card overflow. Static loading/checkout readiness is not a live payment-availability test.
- Native Menu opens/closes with all five links; FAQ opens and exposes its retained answer. The live hydrated homepage changes the selected transaction to Salary credit and the workflow to Export correctly.
- Desktop preview: the live hydrated homepage and its controls remain usable.
- Local typecheck, focused ESLint, public-copy integrity, navigation cleanup, mobile/database source contract and diff whitespace checks pass. No OCR, import, payment or destructive acceptance operations were repeated for this CSS change.

Oxfords checker: three changed UI files, zero failures, two warnings. HomeExperience.module.css many-sizes warning: deliberate distinct marketing headings, body, monetary data and metadata across desktop/phone breakpoints. system/responsive.css many-sizes warning: shared existing app/auth/legal/pricing type scales plus phone overrides; no new type family.

Not verified: Android text scaling/browser chrome, physical-device touch feel, screen-reader output, every role/route/populated dataset, or native mobile hydration. The release does not claim complete mobile acceptance across all 56 routes.
