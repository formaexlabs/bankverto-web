# Background processing investigation — 9 October 2026

The active seven-page statement continued on the server while the browser was absent: worker deliveries at 18:23, 18:26, 18:30 and 18:34 UTC; six continuations and nine encrypted enrichment checkpoints by 18:42 UTC. Its visible progress remained at 70%. This establishes continued server execution, but does not establish acceptable total processing speed.

## Changes

- Dashboard and shared personal/CA statement processing view catch up on visibility, focus and page restoration. Hidden tabs do not poll, and overlapping requests are suppressed.
- Worker and restored extraction chunks preserve monotonic job progress and the original start time.
- Each validated enrichment child range publishes progress immediately; overlapping merged ranges count once.
- Initial model ranges are bounded to eight rows within the existing 18-row checkpoint parents. Completed parent and child checkpoints remain reusable. Pipeline, model, prompt and checkpoint signatures are unchanged.
- Database claim/heartbeat leases and queue visibility are six minutes. The queue consumer still waits at most 280 seconds within its 300-second function, and the worker still yields at its 240-second work budget. Ownership fences and service-only permissions remain intact.

## Verification

- 532 backend tests pass, including child progress, checkpoint reuse, financial-field preservation and restored extraction progress.
- 292 database checks pass, including six-minute lease claim/renewal, stale-owner denial and crash reclamation with the extraction plan intact.
- Foreground polling tests cover hidden pause, immediate return, overlapping events, unmount and error recovery.
- Web typecheck/build pass; lint has zero errors and 33 existing warnings.

Actual provider response latency can still make enrichment slow. These changes do not claim a measured speedup or OCR certification. Full real-scan accuracy, comprehensive responsive visual review and Razorpay activation/live payments remain separate open work.
