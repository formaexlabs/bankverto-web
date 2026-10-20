# Route acceptance matrix — 19 October 2026

All 52 page files are listed. Evidence is cumulative within this project continuation. **Live** means the specifically described state/actions were observed, not every possible button under every role. **Live gate/denial** is permission-state evidence, not positive feature acceptance. Unit/database tests do not replace blocked browser work. Existing public/synthetic QA records are retained; no private customer statements are in this report.

| Route | State | Evidence | Remaining scope |
| --- | --- | --- | --- |
| `/accounts/[id]` | Live fix | Found and fixed wrong INR summary for XXX; live summary/monthly XXX values verified; 471 DB checks | Mixed-currency browser corpus; automated exact-amount/ownership checks pass |
| `/accounts` | Live | Create, rename, archive/restore and statement grouping | Capacity upgrade/downgrade through each purchased plan |
| `/admin/coverage` | Live owner | Sole-owner session renders all eight observed formats, pipeline mix and telemetry boundary; non-owner 404 retained | Broad independently labelled corpus remains separate |
| `/admin` | Live owner | Counts, security summary, diagnostics expansion, both synthetic AI actions and activated payment readiness inspected; no console errors | Inbox reply states need a controlled customer ticket; disabled activation was not re-run |
| `/analytics` | Live scoped | Page and available filters/plan scope inspected; mobile layout | Full metric corpus and all filter combinations |
| `/assistant` | Live scoped | Calculated INR summary and date range; AI consent path inspected | No optional AI question sent; external answer acceptance |
| `/billing` | Live scoped | Actual Plus status and previously verified provider purchase/cancellation | All plan lifecycle, disputes/refunds and failure permutations |
| `/billing/upgrade` | Live scoped | Monthly/annual Personal plans and intent inspected | Final purchases/user-controlled payment |
| `/budgets` | Live | Synthetic INR 1000 budget; spent 375, remaining 625; 390 px | All advanced budget variations |
| `/ca/audit` | Live gate | Free displays audit entitlement; 390 px | Positive paid audit browser role |
| `/ca/billing` | Live scoped | CA Free usage/client capacity and no payments; 390 px | Real paid CA lifecycle |
| `/ca/billing/upgrade` | Live scoped | Monthly/annual switches, capacities, page-credit terms; 390 px | Final purchases/user-controlled payment |
| `/ca/clients` | Live | Synthetic client create/list/upload links; 390 px | Permanent deletion not executed |
| `/ca/documents/[id]` | Live | Three exact rows, evidence drawer/search and automatic source removal; 390 px | Every review-lock/split state |
| `/ca/documents` | Live scoped | List/client scope, CSV preparation, valid schedule IDs and CA Firm gate; 390 px | Positive Firm scheduling and completed file transfer |
| `/ca/invite/accept` | Retired redirect | Retired acceptance redirects; API retirement tested | No retired invitation completion |
| `/ca/invites` | Retired redirect | Redirects to supported workspace navigation; retired APIs tested 410 | No retired team feature advertised |
| `/ca/invoices` | Live scoped | Manual synthetic invoice, filters and no false match for USD versus XXX; 390 px | Positive production currency-matched invoice; DB tests cover it |
| `/ca/ledger` | Live gate | Free displays CA Solo gate; 390 px | Paid ledger mapping and external accounting-system import |
| `/ca` | Live | Practice counts, review needs and latest statements; 390/768 px | Positive larger paid practice dashboard |
| `/ca/portal` | Live denial | Manager without linked client sees No client workspace access; 390 px | Independent client user positive portal flow |
| `/ca/reconciliation` | Live | Manual matched/ignored states and reopen restored; 390/768 px | Real invoice evidence and all exception combinations |
| `/ca/reports` | Live owner + Free gate | Owner report counts/empty state; daily JSON schedule save/disable and database persistence; Free entitlement and 390 px gate | Purchased-plan populated report, full cron run and downloaded output |
| `/ca/requests` | Retired redirect | Redirects to supported workspace navigation; retired APIs tested 410 | No retired request feature advertised |
| `/ca/review` | Live | Queue, evidence drawer and source references; 390 px | Second-user role and every bulk action |
| `/ca/rules` | Live owner + Free gate | Owner preview/create/disable/edit of synthetic rule; final rule disabled; Free CA Solo gate and 390 px checked | Owner override does not prove a purchased Solo role or future-statement application |
| `/ca/settings` | Live | Rename/restore practice; disabled blank deletion confirmation; 390 px | Permanent deletion not executed |
| `/ca/support` | Live scoped | Practice shell, request form and public privacy links; 390 px | Owner reply and request resolution |
| `/ca/upload` | Live | Selected client, official PDF, fresh overlap with Personal; 390 px | 30-file sustained load; free practice now at upload allowance |
| `/contact` | Live | Public email, privacy, complaints and follow-up links; 768 px | Verified named grievance/supplier details |
| `/cookies` | Live | Storage table and 768 px layout | Independent tracker/network audit |
| `/dashboard` | Live | Counts, progress, explicit Carson/Five Star guidance and View issue; 390/768 px | Stress/outage states |
| `/forgot-password` | Live UI | Anonymous render and empty required-email block; recovery routes tested | Controlled mailbox delivery and reset |
| `/login` | Live UI | Anonymous render, required-field block, password show/hide and missing confirmation-link error; routing/resend tests pass | Real sign-in and email verification with owner/controlled mailbox |
| `/merchant-memory` | Live | Saved manual consulting correction and memory; 390 px | Every future-statement match pattern |
| `/` | Live | Homepage examples and Import/Review/Export interactions; 390 px; public HTTP/SEO | Full assistive-technology session |
| `/pricing` | Live | Personal/CA, monthly/annual, features and allowance copy; 390/768 px | Paid final payment requires user; all plan variants not purchased |
| `/privacy` | Live | Full policy text/links and 768 px layout | Operator/provider evidence remains open |
| `/refunds` | Live | Full cancellation/refund copy and 768 px layout | Actual operator refund resolution |
| `/reports` | Live gate | Personal Plus shows Personal Pro requirement | Positive Pro report/export UI |
| `/reset-password` | Live denial | Anonymous access correctly shows email-link guidance rather than a password-update form | Real recovery session and user password entry/change |
| `/settings` | Live scoped | Compact sections; password form; session/privacy links; mobile | Actual password change/global signout requires user participation |
| `/signup` | Live UI | Anonymous render, unchecked consents and disabled submit, CA next intent; auth routes tested | User final signup acceptance, credentials and real email delivery |
| `/statements/[id]` | Live | Exact rows, evidence, source cleanup, source replacement errors; successful new upload | Every sign-off/split state not certified |
| `/statements` | Live scoped | List/search, manual export preparation, Personal Pro schedule gate | Downloaded file content/capture; full paid schedule execution |
| `/subscriptions` | Live scoped | Plus page/plan access and 390 px layout | Independent recurring-series detection corpus |
| `/support` | Live scoped | Signed-in choices and 768 px layout; anonymous contact page and sign-in return link also verified | Do not send test messages to others without specific instruction; owner response flow |
| `/terms` | Live | Full terms and 768 px layout | Verified legal supplier disclosures |
| `/transactions` | Live scoped | Filters, category/name correction and merchant memory; 390/768 px | All multi-row combinations and external file opening |
| `/upload` | Live | Official PDF processed; earlier CSV batch; fresh overlap with CA | Large/long-file sustained batch load and corpus coverage |
| `/workspaces/new` | Live scoped | Practice-creation form and existing synthetic CA creation | All capacity boundary/error states |
| `/workspaces` | Live | Personal/CA selection and preserved practice context | Independent second-user scope session |

## Fresh continuation pass — 20 October

`launch-route-observations-2026-10-20.json` records 47 owner-route patterns (including all three retired redirects) plus four fresh anonymous auth pages on the PR 135 review origin. The existing owner practice has no documents, so CA document-detail acceptance remains the earlier cumulative evidence above. All 52 source page routes are accounted for; this is not an assertion that every role/state/control was successfully exercised.

The desktop render inventory found no document-level horizontal overflow. `/ca/support` initially reached the bounded workspace-access error; its visible Retry recovered to the actual form and recorded request. This transient failure remains in the observations. No runtime error clusters were found in the inspected 15-minute window. Owner Admin, coverage, audit trail, ledger form and Personal report now have fresh owner render evidence, which is distinct from a purchased role. Default Run report was exercised. Manual export with reversed dates returned `Invalid date range.`.

The controlled owner ticket was opened in Admin, replied to, followed up from Help, closed, marked resolved/in progress and finally closed again. The database deliberately treats an owner replying to their own ticket as the requester. This exposed an incorrect client assumption that all replies set in-progress; the correction displays the authoritative returned status and excludes resolved tickets from active counts. It does not substitute for an independent customer's cross-account reply session. No external email was sent.

At 390 px, signup's two consent boxes remain unchecked and measure 20 × 20 px; the Terms link is underlined/brand colored and Create free account remains disabled. Show/hide and empty sign-in validation work; recovery blocks an empty email; reset without a recovery session shows guidance. No account, policy acceptance, password change or email delivery was performed.

Final production receipt: PR 136 / `dpl_6NaMBHqzRQRJJkhEfFu4vtpK9s5r` READY. The changed support status/count, invalid Analytics/Reports ranges and valid report display were retested successfully. The same-owner ticket is closed. The fresh CA upload attempt was blocked before submission by the current browser file transfer; the earlier CA detail receipt remains cumulative.
