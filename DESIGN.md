# Bankverto Design System (active baseline)

## Brand & Visual Mood

Swiss archival ledger clarity paired with restrained tactile utility. Primary action uses Ember orange (`--color-orange`, `#fc5000`), secondary emphasis uses Violet (`--color-violet`, `#524ae9`), and positive financial/verification states use Verified green (`--color-verified`, `#16a34a`).

- **Canvas:** `#e2e2df` (`--color-canvas`)
- **Paper / panels:** `#f7f6f2` (`--color-paper`), `#f7f6f3` (`--color-panel`)
- **Ink:** `#070607` (`--color-ink`), Charcoal `#151317` (`--color-charcoal`), Muted `#575552` (`--color-muted`)
- **Semantic tokens owner:** `app/styles/tokens.css` (color, spacing, radius, elevation, motion, and material tokens). Base rules live in `app/styles/base.css`, public shell in `app/styles/public.css`, and workspace shell in `app/styles/app-shell.css`.

## Typography

Loaded via `next/font/google` in `app/layout.tsx`:

- **Display:** Barlow Condensed (`--font-display`, weights 800, 900)
- **Body & UI:** DM Sans (`--font-sans`, weights 500, 600, 700)
- **Numbers:** Tabular numerals (`tabular-nums`) for all financial amounts, balances, and counts; right-aligned numeric table columns.
- **Open Graph renderer:** `app/opengraph-image.tsx` still reads the bundled `.otf` display/body assets in `app/fonts/`.

## Material, Elevation & Motion Tokens

Defined in `app/styles/tokens.css`:

- `--material-regular`: `rgba(247, 246, 242, 0.78)` (opaque `#f7f6f2` under `prefers-reduced-transparency: reduce`)
- `--material-thick`: `rgba(247, 246, 242, 0.92)` (opaque `#f7f6f2` under `prefers-reduced-transparency: reduce`)
- `--blur-regular`: `blur(18px) saturate(1.4)` (`none` under `prefers-reduced-transparency: reduce`)
- `--edge-highlight`: `inset 0 1px 0 rgba(255, 255, 255, 0.65)`
- `--shadow-low`, `--shadow-med`, `--shadow-float`: restrained elevation for floating surfaces and overlays only; static ledger tables and work surfaces stay flat.
- `--duration-fast` (`150ms`), `--duration-base` (`240ms`), `--ease-entrance` (`cubic-bezier(0.22, 1, 0.36, 1)`), `--ease-ios-sheet` (`cubic-bezier(0.32, 0.72, 0, 1)`).
- **Motion runtime:** `app/components/MotionProvider.tsx` wraps the app with `<MotionConfig reducedMotion="user">` and `<LazyMotion features={domAnimation}>`. Marketing components without `layout`/`layoutId`/`drag` use `m.*`; interactive segmented controls using `layoutId` retain `motion.*`.

## Interaction & Confirmation Pattern

- **Inline confirmations, no modals:** Destructive and confirmation flows use inline patterns (`app/components/InlineConfirm.tsx` and inline panels) rather than modals, dialogs, or drawers.
- **Viewport & mobile:** Full-height shells use `100dvh` (`app/styles/app-shell.css`, `app/styles/base.css`, `app/styles/public.css`, `app/auth/confirm/route.ts`). Touch targets are at least `44px` tall, mobile inputs are at least `16px`, and `viewport.themeColor` provides light (`#e2e2df`) and dark (`#151317`) values.
- **Icons:** Lucide React (`lucide-react`) across all interactive controls.

## Financial Truth & Product Boundaries

- Never let sample data, UI copy, or animation impersonate live backend state. Keep original bank narration and exact decimal arithmetic visible.
- All authorization, plan quotas, billing prices, Razorpay IDs, currency availability, and processing state are enforced server-side.
- Marketing and upgrade copy must only advertise live, backed capabilities. Unverified roadmap features stay out of public pricing cards.
- Preserve existing routes, source-evidence affordances, Personal vs. CA workspace isolation, and DB-enforced limits.
