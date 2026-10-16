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


Live PDF acceptance on release 0.12.33 completed on the first attempt after the
supervisor fix: four pages, seven exact transactions, seven Qwen-enriched rows,
closing balance 885.00. Completion at 16:54:38.611 UTC was followed by verified
Storage removal at 16:54:39.783 UTC. Raw extraction and enrichment checkpoints
were both absent, with no pending source-deletion task. Only independently
generated synthetic inputs were used. Earlier synthetic attempts exposed a
production child-lifecycle failure: the old PID/PDEATHSIG guard killed healthy
extractors with signal 9 in the hosted runtime. A private supervisor-liveness
pipe now tracks the actual owner lifetime and terminates the whole child session
on supervisor loss. Full backend validation: 1,005 passed.

The deployed failed-state UI was checked using a synthetic failed job: explicit
Stopped/action-needed state, no stale percentage or ETA. A remaining empty-table
message that incorrectly said failed statements were still processing was
replaced with status-neutral guidance. Frontend production build, typecheck,
61 test files and CSS parsing passed; lint has zero errors and 34 existing
warnings. Live assets include the shared mobile fixes. Rendered phone/tablet
coverage remains unavailable in this browser and is not claimed.
