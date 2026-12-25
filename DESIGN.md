# Bankverto Design System (Phase 1 — Apple Foundation)

## Skill & Contract Precedence

1. **Repo truth & contracts** — `DESIGN.md`, `app/styles/tokens.css`, exact logo & light brand palette (`#fc5000`, `#524ae9`, `#070607`, `#e2e2df`, `#f7f6f2`, verified green `#16a34a`, danger red `#dc2626`), plain `motion.*` with **no** `LazyMotion` (per `a02a07ae`), `InlineConfirm` (no modals for destructive confirms), and all CI contract tests.
2. **Apple design skills** — `apple-design`, `apple-web-app`, and `glassmorphism` govern springs, interruptible motion, translucent floating chrome, size-specific tracking, safe areas, and reduced-motion / reduced-transparency / high-contrast fallbacks.
3. **Engineering quality** — `ui-ux-pro-max`, `a11y-debugging`, `web-perf`, `react-best-practices`.
4. **Restraint & copy hygiene** — `unslop` / `unslop-text`.

## Brand & Color Tokens (Light + Dark)

Semantic tokens owner: `app/styles/tokens.css`. Base rules live in `app/styles/base.css`, public shell in `app/styles/public.css`, and workspace shell in `app/styles/app-shell.css`.

`color-scheme: light dark` is set on `:root`. Light-mode brand colors are immutable:

| Token | Light | Dark | Notes |
| --- | --- | --- | --- |
| `--color-orange` | `#fc5000` | `#fc5000` | Primary action fill |
| `--color-orange-text` | `#c93f00` | `#ff7a3d` | AA text on surface (dark 5.29–7.12:1) |
| `--color-violet` | `#524ae9` | `#524ae9` | Secondary brand fill |
| `--color-violet-text` | `#463ed6` | `#9f99ff` | AA text on surface (dark 5.54–7.45:1) |
| `--color-canvas` | `#e2e2df` | `#151317` | Matches `viewport.themeColor` |
| `--color-paper` / `--color-surface-1` | `#f7f6f2` | `#1e1c21` | Primary elevated surface |
| `--color-panel` / `--color-surface-2` | `#f7f6f3` | `#26242a` | Secondary elevated surface |
| `--color-surface-3` | `#efeee9` | `#2f2c34` | Tertiary elevated surface |
| `--color-ink` | `#070607` | `#f4f3ef` | Primary text (dark 12.36–16.63:1) |
| `--color-ink-secondary` | `#2e2c30` | `#d1cfc9` | Secondary text (dark 8.81–11.85:1) |
| `--color-muted` | `#575552` | `#a9a6a0` | Muted text (dark 5.65–7.60:1) |
| `--color-verified` / `--color-verified-text` | `#16a34a` / `#14532d` | `#16a34a` / `#4ade80` | Positive financial state (dark text 7.87–10.60:1) |
| `--color-danger` / `--color-danger-text` | `#dc2626` / `#991b1b` | `#dc2626` / `#f87171` | Destructive/error state (dark text 4.96–6.67:1) |
| `--border-hairline` | `1px solid rgba(7, 6, 7, 0.1)` | `1px solid rgba(244, 243, 239, 0.12)` | Restrained structural border |
| `--border-strong` | `1px solid rgba(7, 6, 7, 0.2)` | `1px solid rgba(244, 243, 239, 0.22)` | Controls & active outlines |

### CSP-Safe Theme Switching

No unnonced inline `<script>` is added to `app/layout.tsx`. Dark mode activates via:

- `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ... } }` (follows OS setting automatically)
- `:root[data-theme="dark"] { ... }` (explicit override hook)
- `:root[data-theme="light"] { color-scheme: light; }` (explicit light override hook)

## Typography

- **Display (`--font-display`):** Barlow Condensed (loaded via `next/font/google`, weights `800`, `900`), tracking `-0.02em`.
- **UI & Body (`--font-ui`, aliased by `--font-sans`):** Native system UI stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`), tracking `0`. DM Sans was removed from `app/layout.tsx` after confirming zero test or CSS assertions reference it.
- **Numbers:** `font-variant-numeric: tabular-nums` on all financial amounts, balances, and counts; right-aligned numeric table columns. Zero animation on financial numbers.
- **Open Graph renderer:** `app/opengraph-image.tsx` still reads the bundled `.otf` display/body assets in `app/fonts/`.

## Materials, Accessibility & Safe Areas

Defined in `app/styles/tokens.css`:

- **Light materials:** `--material-regular` (`rgba(247, 246, 242, 0.78)`), `--material-thick` (`rgba(247, 246, 242, 0.92)`), `--edge-highlight` (`inset 0 1px 0 rgba(255, 255, 255, 0.65)`), `--shadow-float`.
- **Dark materials:** `--material-regular` (`rgba(30, 28, 33, 0.78)`), `--material-thick` (`rgba(38, 36, 42, 0.92)`), `--edge-highlight` (`inset 0 1px 0 rgba(244, 243, 239, 0.14)`), `--shadow-float`.
- **Reduced transparency (`prefers-reduced-transparency: reduce`):** opaque surfaces and `--blur-regular: none` for both light and dark modes.
- **High contrast (`prefers-contrast: more`):** stronger borders and opaque surfaces for both light and dark modes.
- **Safe-area helpers:** `--safe-top`, `--safe-right`, `--safe-bottom`, `--safe-left` using `env(safe-area-inset-*, 0px)`.

## Motion & Spring Presets

`app/components/MotionProvider.tsx` wraps the app with `<MotionConfig reducedMotion="user">`. Components use plain `motion.*` directly (no `LazyMotion`). Only GPU-composited `transform` and `opacity` are animated; zero animation on financial numbers.

Standardized presets in `lib/motion.ts` (matched by CSS duration/easing tokens in `app/styles/tokens.css`):

| Preset | Definition | Use |
| --- | --- | --- |
| `SPRING_DEFAULT` | `{ type: "spring", visualDuration: 0.4, bounce: 0 }` | Standard entrances, layout shifts |
| `SPRING_MICRO` | `{ type: "spring", visualDuration: 0.24, bounce: 0 }` | Tap feedback, small toggles, stagger items |
| `SPRING_SHEET` | `{ type: "spring", visualDuration: 0.4, bounce: 0.15 }` | Momentum-driven sheets & overlays |

`CapsuleButton` uses `whileTap={{ scale: 0.97 }}` with `SPRING_MICRO` and enforces a `44px` minimum touch target on mobile (`<= 768px`).

## Interaction & Product Boundaries

- **Inline confirmations, no modals:** Destructive and confirmation flows use inline patterns (`app/components/InlineConfirm.tsx` and inline panels).
- **Viewport & mobile:** Full-height shells use `100dvh`; mobile inputs stay at least `16px`; `viewport.themeColor` provides light (`#e2e2df`) and dark (`#151317`) values.
- **Stylesheet contracts:** Keep `app/styles/public.css` `< 50 KB`; do not add `overflow-x: hidden` or `overflow-x: clip` to `app/styles/app-shell.css`.
- **Icons:** Lucide React (`lucide-react`) across interactive controls; `productIcons[iconKey]` remains preserved in `app/components/PageHeader.tsx`.
- **Financial truth:** Never let sample data, UI copy, or animation impersonate live backend state. Keep original bank narration and exact decimal arithmetic visible.
