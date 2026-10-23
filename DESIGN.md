# Bankverto interface system

## Direction and reference lock

A financial workspace should make records, exceptions and source evidence easy to find. Use a white working canvas, a quiet warm-gray navigation rail, graphite typography and Ember only for selection and useful emphasis. Keep the existing licensed Plus Jakarta Sans; use Instrument Serif only for the account-entry narrative. Do not use the supplied personal-use-only Neue Corp font commercially.

Primary reference: [Linear, Behind the latest design refresh](https://linear.app/now/behind-the-latest-design-refresh), March 2026. Apply its separation of location, navigation and task controls, and its restrained borders. Do not copy its product or visual identity.

Bounded secondary references: [Mercury Insights](https://mercury.com/insights) for tabular financial hierarchy; [Ramp expense management](https://ramp.com/expense-management) for nearby evidence and progressive disclosure. The Refero style service was attempted but requires a subscription; no paid service was added.

Engineering references: React Thinking in React and state preservation; installed Next.js 16 CSS, local fonts and metadata documentation; W3C WCAG 2.2, reflow and accessible tables; web.dev responsive design, container queries, CLS and reduced motion; GSAP matchMedia. The Designing in the Browser container-query episode was used as a reference, not claimed as a completed video course.

## Shared contract

- Maximum page width: 1280px. Shared edges use gutters of 32px desktop, 24px tablet and 16px phone. Reading and one-task forms have deliberately narrower internal widths.
- Spacing: 4, 8, 12, 16, 20, 24, 32, 48, 64px. Panels use 24px desktop and 20px phone.
- Product headings: 30px desktop, 26px phone. Section headings: 18–20px. Body: 14–15px; supporting labels: 12px. Financial amounts use tabular numerals and exact decimal strings.
- Panels: 12px corners; controls: 8px. No decorative shadows on routine work surfaces. Metrics form a shared strip, not floating unrelated cards.
- PageHeader owns task hierarchy. TableFrame owns accessible horizontal overflow. Existing mobile-card tables retain their semantics; the identity ledger has a purpose-built phone composition.
- Buttons have visible focus, pressed feedback, disabled and pending states. Mobile controls are at least 44px tall. Confirmation dialogs retain focus trapping, Escape and trigger restoration.
- Motion: short opacity reveals and control feedback; no financial-number animation, looping decoration or hero parallax. Reduced-motion preference disables nonessential animation.
- Brand: one rotationally balanced mark of two interlocking directional ribbons, a readable wordmark and coordinated full-color, monochrome, reversed and favicon assets.

## Route inventory and acceptance

All 49 page routes were inspected in source before changes. The shared contract covers Personal finance, CA practice, client documents, review, reconciliation, reporting, team, invitations, requests, billing, settings, support, admin, account entry, workspace setup, pricing and legal pages. Dynamic document routes and redirect routes retain their existing controllers.

Acceptance targets: 320, 768, 1024, 1363 and 1920px; no page overflow, readable exact amounts, reachable actions, deliberate stacking and stable loading states. Check empty, populated, error, disabled, gated and modal states. Preserve Personal/CA scopes, protected routes, request boundaries, AI/financial separation, billing and all existing operations.

Verification records must distinguish live rendered checks from source checks. Restricted admin, paid entitlements and unavailable browser viewport controls are not represented as fully tested. No private financial data is sent to external screenshot services.

## Landing-page composition

The landing page uses a left-aligned introduction, an interactive statement example and a shared 1200px container. On phones the header contains the brand and a labelled Menu; the main account action stays in the hero. Example transactions group the date with the category and keep the amount separate. Narrow 320px rows place the amount below the identity rather than shrinking it.

Phone gutters are 20px, body copy 16px with 1.6 leading, section headings 26px and transaction names 14px. Workflow controls retain equal columns and 52px touch targets. Workspace articles stack with content-led spacing. FAQ answers use native disclosures. Footer links use 14px text and 44px targets, with a single legal-link column below 500px.

Workspace mobile typography uses 14px table values, 13px form labels and supporting metric text, and 16px inputs. Overview and analytics metrics use full-width wrapping rows below 660px, keeping labels and figures together when they fit. These layouts must preserve exact monetary values, focus and all existing record controls.
