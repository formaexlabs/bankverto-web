# Bankverto design system

## Design read

Reading this as: a high-trust financial-data product for individuals and accounting practices, with a calm editorial / precision-instrument visual language.

## Direction

Bankverto is light-first and deliberately restrained. Public pages use larger editorial composition; authenticated surfaces are denser and task-led. Both use the same warm paper canvas, precise graphite type, white working surfaces, one rust/ember accent, tabular financial numerals, and a small set of consistent interaction states.

The reference material is used as a quality bar rather than a template: Ventriloc contributes warm paper, whitespace and quiet financial surfaces; Origin contributes disciplined numerical hierarchy; Systems For UI contributes confidence and contrast without importing its all-caps brutalism, giant radii, mint/yellow palette, or oversized condensed display system.

## Core tokens

- Canvas: `#F7F6F2`
- Primary surface: `#FFFFFF`
- Secondary surface: `#EFEEE9`
- Raised/quiet surface: `#F3F1EC`
- Primary text: `#202020`
- Secondary text: `#4D4D4D`
- Muted text: `#6D6A63`
- Hairline: `#D8D4CA`
- Brand rust/ember: `#B84929`
- Brand rust hover: `#95381F`
- Success surface/text: `#E6F0E6` / `#285B35`
- Warning surface/text: `#F4E8C8` / `#6B4B08`
- Error surface/text: `#F2DAD6` / `#842E27`

Typography uses a production-safe system sans stack rather than importing the proprietary fonts in the references. Large headings stay medium-weight and editorial rather than bold/condensed. Numerical surfaces use tabular figures; technical metadata uses the system mono stack.

Spacing follows an 8px base rhythm with optical exceptions. Product page width is capped at 1440px; readable prose is kept near 65–72 characters. Working cards use a restrained asymmetric radius (`18px 4px 18px 18px`) to create a subtle editorial signature; nested controls use 8–12px radii; navigation may use a soft capsule where grouping benefits from it.

Shadows are avoided for ordinary cards. Hierarchy comes from canvas/surface contrast, spacing, borders, and occasional inverted sections. The brand accent is functional punctuation—links, focus, key indicators, and selected states—not a decorative fill applied everywhere.

## Logo system

Explored concepts:

1. Document fold flowing into ledger rows — clear but too close to a generic file icon.
2. `BV` monogram built from financial bars — compact but too easy to read as a chart.
3. Two evidence brackets connected by extracted rows — source on the left, structured record on the right, with a rust bridge that changes shape as it crosses the mark.

Direction 3 was selected. The graphite brackets represent source evidence and structured output; the rust rows represent the transformation while remaining visibly connected to both sides. It stays legible in monochrome and at favicon scale without gradients or fine detail.

Production assets:

- `/public/bankverto-mark.svg` — icon-only mark
- `/public/bankverto-logo.svg` — horizontal lockup
- `/public/bankverto-logo-reversed.svg` — reversed lockup
- `/public/bankverto-logo-stacked.svg` — compact stacked lockup
- `/public/bankverto-logo-mono.svg` — single-color lockup
- `/public/bankverto-mark-mono.svg` — single-color icon fallback
- `/public/icon.svg` — transparent app/fav icon
- `app/components/Brand.tsx` — React brand component

Clear space: keep at least one quarter of the mark width around the icon. Recommended minimum: 20 CSS px for the icon-only mark and 96 CSS px for the horizontal lockup. Do not distort, rotate, recolor individual geometry arbitrarily, add gradients, or place the full-color mark on low-contrast backgrounds.

## Interaction and motion

Motion is limited to route progress, useful public-page reveals, hover/press feedback, and processing state. Frequent controls use fast 120–180ms transitions on color, opacity and transform only. Reduced-motion preferences disable non-essential movement. Focus states remain visibly rust-colored and never depend on hover.

## Accessibility and data UI

Targets WCAG 2.2 AA for text and controls. Controls aim for 44px touch height where practical. Statuses pair color with text/dots. Dense tables keep headers visible, align numeric values, preserve horizontal overflow inside the table container rather than on the page, and collapse supporting metadata before primary financial fields on narrow screens.
