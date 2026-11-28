# TallyPrime XML import and re-import acceptance

## Scope and safety

This is an external acceptance test, not a synthetic unit test. It must be performed by an authorized adult operator using a licensed TallyPrime installation and a newly created disposable company. Use only the synthetic data generated below. Never import this pack into a production company or a real client's books.

The required gate is XML voucher import followed by a repeat import of the identical XML. The XLSX file is generated for a separate optional check; do not count XLSX acceptance as passed unless its own TallyPrime mapping/import path is verified.

## 1. Generate the acceptance pack

From the repository root, install the locked dependencies and create a fresh output folder outside the repository:

```powershell
npm ci
$pack = Join-Path $env:TEMP ("bankverto-tally-qa-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
node scripts/prepare-tally-acceptance.cjs $pack
if ($LASTEXITCODE -ne 0) { throw "TallyPrime acceptance pack generation failed." }
Get-ChildItem $pack
```

The pack contains:

- `bankverto-tally-qa.xml` — the required XML import fixture.
- `bankverto-tally-qa.xlsx` — optional spreadsheet fixture.
- `expected.json` — exact synthetic rows, vouchers, and expected counts.

The generator intentionally includes one synthetic review-required transaction routed to `QA Suspense` using the explicit acceptance-only suspense override. This checks the suspense path; it is not permission to export unreviewed production transactions by default.

## 2. Create a disposable TallyPrime company

Create a fresh company named exactly `Bankverto Synthetic QA`. Do not clone or restore a production company. Create these ledgers if they are not already present:

| Ledger | Suggested parent / configuration |
| --- | --- |
| `QA Bank` | Bank Accounts; use as the bank ledger |
| `QA Expenses` | Indirect Expenses |
| `QA Sales` | Sales Accounts |
| `QA Suspense` | Suspense A/c |
| `QA Party` | Sundry Debtors; enable bill-wise details and maintain balances bill-by-bill |
| `Cash` | Use the default Cash ledger or create it under Cash-in-Hand |

Keep the company features consistent with the import requirements. In particular, bill-wise entry must be enabled for `QA Party` before importing the bill allocations.

## 3. First XML import

1. Take a backup of the disposable company before importing.
2. In TallyPrime, open **Alt+O → Import → Configuration**.
3. Set exception handling to **Stop Import at First Exception**. Do not choose Ignore Exceptions.
4. Open **Alt+O → Import → Transactions**.
5. Select `bankverto-tally-qa.xml` from the generated output folder and import it.
6. Review the import summary and Exceptions report. Do not accept a partial import as a pass.
7. Open Day Book and verify the imported vouchers and ledger entries.

Expected first-import result:

| Voucher type | Expected count |
| --- | ---: |
| Payment | 3 |
| Receipt | 2 |
| Contra | 1 |
| **Total** | **6** |

Also verify the `QA-INV-A` bill allocation for INR 120.00 and `QA-INV-B` for INR 150.00 under `QA Party`. Confirm the bank allocations are present and inspect Bank Reconciliation. TallyPrime's import guidance notes that bank allocations require the relevant bank date, ledger amount, and bank details.

## 4. Repeat-import / idempotency check

1. Open **Alt+O → Import → Configuration**.
2. Set **Overwrite voucher when a voucher with the same GUID exists** to **Yes**.
3. Import the exact same `bankverto-tally-qa.xml` file again into the same disposable company.
4. Re-open Day Book and Statistics.

Pass only if the company still contains six vouchers total, with the same 3 Payment / 2 Receipt / 1 Contra distribution, no duplicate vouchers, no import exceptions, and the same ledger totals and bill allocations. The generated XML carries stable per-transaction identifiers; this real import confirms that the installed TallyPrime release accepts them and applies its same-GUID overwrite behavior.

## 5. Evidence required to close the acceptance item

Record the following using synthetic data only:

- TallyPrime release/version and operating system.
- Disposable company name and confirmation it was freshly created.
- First-import created/altered/ignored/error/exception counts.
- Second-import created/altered/ignored/error/exception counts.
- Day Book voucher count before and after the second import.
- Confirmation of the two bill references and bank allocations.
- Any Tally.Imp error text and the relevant synthetic XML fragment if the test fails.

Acceptance is **pending** until the adult operator records a clean first import and a clean repeat import. Unit tests, XML parsing, and a successful website build do not substitute for this real TallyPrime test.

## References

- [TallyHelp: Import Data from XML or JSON](https://help.tallysolutions.com/import-data-from-xml-or-json/)
- [TallyHelp: Understanding Import Data and overwrite configuration](https://help.tallysolutions.com/getting-started-with-importing-data-into-tallyprime/)
- [TallyHelp: Import Data FAQ](https://help.tallysolutions.com/import-data-faq/)