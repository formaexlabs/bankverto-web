# Intentional section design for Bankverto

Date: 6 November 2026

## User concern

The previous release added the same standalone animated text card to six public pages. The statements were useful, but their placement interrupted the flow, sometimes duplicated the next heading and added a generic boxed area to otherwise distinct layouts.

## Rules used

The supplied `unslop_SKILL.md` guides every new sentence. The supplied `landing-page-design_SKILL.md` establishes deliberate section order, two line benefit copy, spacing and one time IntersectionObserver motion. The `ux-writing_SKILL.md` requires action language and direct next steps. `site-architecture_SKILL.md` keeps one Features overview and the two actual Workspaces. `figma-designer_SKILL.md` contributes shared spacing, alignment, and responsive hierarchy without introducing Figma or Tailwind into the existing Next.js/CSS codebase.

## Integrated public pages

| Page | Before | New location | Why |
| --- | --- | --- | --- |
| Homepage | Detached band between transaction example and CA pitch | Heading in the existing Personal/CA workspace-choice section | The statement now introduces the two actual choices and sits above their cards |
| Features | Detached band between statement conversion and personal tools | Heading within the Personal Finance feature section | The core benefit sits next to the tools it describes |
| Pricing | Detached band after the live plan catalog | Heading of the existing live plan comparison section | Plan choice and limits are seen together; checkout logic stays unchanged |
| Converter | Detached band after the review feature list | Heading that introduces the conversion benefits and evidence | One purposeful message beside the real extraction features |
| Personal Finance | Detached band after the planning timeline | Heading inside the existing spending and budget planning section | The statement belongs to planning, not the footer |
| CA Workspace | Detached band between practice steps and capabilities | Heading inside the existing CA capabilities section | The message introduces the workflow and evidence it describes |

The six statements use one shared word reveal component but different copy, layout contexts and section structure. Each sentence has an authored line break. No duplicate heading, background card, autoplay video, gradient or perpetual scroll listener is introduced.

## Route-wide shared layout

The same design tokens and responsive stylesheet apply to signed-in Personal pages, CA pages, support, admin pages, login and account creation, and legal documents. Shared PageHeader retains icon, title, description, and available actions. Refinements cover spacing, type weights, card shape, summaries, filters, long tables, empty states, form focus, and small screens. They do not rename pages, alter financial values, change entitlement rules, replace permissions, or touch checkout or processing code.

## Validation

- [x] Six public reveal instances placed inside existing named sections.
- [x] No extra standalone reveal containers remain.
- [x] Headings retain IDs used by accessibility labels.
- [x] Two explicit thought lines with word order preserved for screen readers.
- [x] Server-rendered text is visible when JavaScript does not run.
- [x] Reduced-motion setting displays complete text without movement.
- [x] Shared typography, cards, tables, input focus, legal pages, account entry, and recovery states styled.
- [x] Existing SEO URLs, navigation, fees and document processing untouched.
- [ ] Real-device screenshot review of populated authenticated pages at 280, 320, 390, 430, 768, 1024, and 1440 CSS pixels.
- [ ] VoiceOver and TalkBack verification on forms, menus, dialogs and tables.
- [ ] Live performance measurements after rollout.

This is an integrated design pass across route families. It does not claim pixel-by-pixel approval of all sixty routes.
