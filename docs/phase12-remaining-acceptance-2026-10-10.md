# Phase 1 / Phase 2 acceptance checkpoint — 10 October 2026

## Verified additions

- Backend v0.12.28 / extraction v33: explicitly printed Japanese (year/month/day), Korean (year/month/day), and ISO dotted source dates; strict financial date validation. **This is text-layer/schema and pre-labelled geometry support, not native Japanese/Korean raster OCR**.
- Entitlement-aware priority *backlog isolation* for Personal Plus/Pro and CA plans with `priority_processing`. The existing default topic remains unchanged; an entirely separate Vercel Queue topic processes entitled events through the same authenticated worker and lease/checkpoint guards.
- No client-controlled priority flag; the server looks up `has_plan_feature` for the **authorized job workspace**, and any false/error resolves to the normal queue.
- Existing global Cloudflare free-account capacity, per-job limits, and rate caps remain authoritative. Two queue topics **do not guarantee that priority jobs always finish first** and must not be sold as a quantified SLA.
- Supabase security review: 49 authenticated SECURITY DEFINER routines, zero anonymous EXECUTE grants in the public schema. Forty-eight have direct authentication/authorization helper symbols; `set_document_deletion_intent` delegates to `can_manage_financial_workspace`, which checks the caller's Personal ownership or CA manager role. **This is a source-level reachability screen, not an independent vulnerability audit**, and does not remove the warning without deliberate access-contract changes.

## Outstanding sign-offs (do not mislabel as complete)

1. Obtain a privacy-safe, consented corpus of **original** difficult Indian and international bank scans with independent date, amount, direction, reference, row-count, opening/closing and running-balance labels. Measure accuracy including abstentions and failures, not only successful statements. No customer source documents are committed.
2. Run multi-role authenticated owner/manager/staff/client tests, attempted cross-practice reads/writes, real phone/tablet and keyboard/screen-reader sessions. Synthetic CI and static layout assertions cannot replace this.
3. Complete scheduled exports, CA invoice matching, and external accounting integrations or remove their unready availability claims. Enterprise promises need separate provisioning/contracting.
4. Confirm actual legal-supplier disclosures, Vercel commercial-use permission, data-processing/transfer agreements, incident contact, required log retention and refund operations. Never set confirmation flags without external evidence.
5. End-to-end load-test both queue lanes with realistic volumes, Cloudflare free neuron exhaustion and identical idempotency/leases; no paid plan or live financial record is used for synthetic QA.

Paid catalog remains inactive and Razorpay activation is deliberately deferred.
