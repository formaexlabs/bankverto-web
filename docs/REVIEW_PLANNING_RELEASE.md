# Review and planning workflows

This release adds source previews linked to transaction page references, batches of up to 30 uploads, selection-based review with correction undo, financial-year completeness, confirmed transaction links and exact splits, Tally XML, audited review locks, rollover budgets, savings goals and manual assets/debts.

Personal and CA billing remain separate. Requests and invitations remain retired. Razorpay remains deferred. No paid infrastructure or additional enrichment calls are introduced.

## Where to find the controls

- Upload: multiple files, optional PDF password and Personal account assignment. Saved statements retain the existing unlock-and-resume password prompt. Rate limits pause the batch; retry uses the saved document/job.
- Statement transactions: open a row's source or match/split its amount. Choose rows to mark reviewed after confirming their names and categories. Only a practice manager can correct client records.
- Statement details: confirm the statement's printed coverage dates/account label, then sign off. Reopening requires a reason.
- Statements/Documents: expand financial-year coverage. CA coverage requires a selected client. Printed or user-confirmed date ranges establish coverage; transaction activity dates do not.
- CA client Documents: expand Export to Tally. Select one completed INR statement and enter the exact company and bank ledger names. Reviewed rows and distinct mapped allocation ledgers are required.
- Personal Budgets: enable rollover on eligible plans and expand Savings goals. Historical funding limits preserve past-month allowance calculations. Confirmed refunds reduce spending in the month received.
- Personal Accounts: expand Net worth and debt planning. Enter dated balances manually; different currencies are kept separate and goals are excluded from net worth. Loan projections are fixed-payment estimates.

## Data safeguards

Original transaction dates, money, direction and bank descriptions stay unchanged. Links and allocations are separate audited records. Split totals use decimal arithmetic. Confirmed internal transfers and card settlements are excluded from consolidated spending/income; a linked purchase refund reduces its original spending category. Gross bank inflow/outflow remain available.

Review locks are enforced by database triggers, including privileged worker updates. A workspace advisory lock serializes review changes. Deletion is reserved before private storage removal, so a concurrent sign-off cannot leave a locked record without its source. Failed database deletion can be retried with the same ID.

Tally exports carry balanced Payment/Receipt vouchers, exact amounts, escaped Unicode text and stable remote IDs. This is a supported XML-format export, not certification of an actual Tally installation/import. First import into a backup company and check the import log. Foreign currency vouchers, invoices and automatic ledger creation are outside this release.

## Validation limits

Database/RLS tests cover Personal and CA manager/client scopes, exact calculations, rejected edits and review locks. Extraction tests and the synthetic Tesseract scan benchmark are reproducible in the processing repository. The offline corpus benchmark accepts independent ground truth and counts abstentions as failures. Synthetic results do not establish accuracy on real Indian bank statements.

Actual phones/tablets, eligible live paid/admin/client accounts, a real labelled statement corpus, and a live Tally installation are required for the remaining acceptance checks. Do not label these as tested from viewport or database fixtures.
