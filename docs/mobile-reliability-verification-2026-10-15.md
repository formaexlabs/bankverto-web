# Mobile layout and terminal processing follow-up — 15 October 2026

Shared responsive changes cover the Personal/CA shell and page-header actions,
record tables, narrow forms, export controls, compact processing cards, settings,
source review, confirmations, authentication/legal pages and small-screen metrics.
The public homepage puts all navigation/entry actions in its menu below 380px;
invoice controls retain 16px type and 44px minimum height on touch-sized layouts.
The portal now uses the shared action layout instead of inline flex styling.

Removed global horizontal clipping: it hid overflow defects and created a body
scroll ancestor that interfered with sticky navigation. Added shrinkable form
controls and wrapping content, stacked phone headers/exports and record labels,
removed redundant phone workspace identity, bounded menu/dialog heights with
safe-area padding and made long failure titles fully readable.

Terminal database status now takes precedence over stale stage/progress values.
Failed jobs show explicit stopped/action-needed copy and no completion percentage,
ETA, animated bar or processing stages. Active jobs retain real determinate
progress. Dynamic server-render tests cover failed states with stale stages,
completed/password states, active progress and nonfinite telemetry.

Live authenticated synthetic CSV acceptance passed upload→queue→enrichment→three
saved rows, followed by verified original deletion and disappearance of source
download controls. No customer statement was opened or reprocessed. Source and
regression review covers shared page families; the environment's browser exposes
no phone/tablet viewport control and blocks local visual fixtures. This report
does not claim rendered phone/tablet coverage or a complete mobile visual sign-off.

Both previous source-deletion migrations remain installed. No additional database
migration, paid service or GitHub Actions rerun is required for this follow-up.
