# TallyPrime XML import and re-import acceptance

## Scope and safety

This is an external acceptance test, not a synthetic unit test. It must be performed by an authorized adult operator using a licensed TallyPrime installation and a newly created disposable company. Use only the synthetic data generated below. Never import this pack into a production company or a real client's books. If any synthetic QA narration rules (such as `BANKVERTO_QA_RECEIPT_*`) are created during live testing, create them only inside isolated QA test workspaces/accounts and delete them immediately after the run.

The required gate is XML voucher import followed by a repeat import of the identical XML. The UI also offers a separate TallyPrime Excel voucher workbook, so that format needs its own mapping/import check before it can be described as TallyPrime-importable or re-import-safe. Do not confuse either voucher export with TallyPrime's separate bank-statement reconciliation import, which is performed from Bank Reconciliation → Alt+O → Bank Statements.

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
- `bankverto-tally-qa.xlsx` — separate voucher workbook for a second, user-defined Excel-mapping acceptance test; it is not part of the XML acceptance pass.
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

Keep the target company's F11 features consistent with the requirements of the voucher data. In particular, bill-wise entry must be enabled for `QA Party` before importing the bill allocations.

## 3. First XML import

1. Take a backup of the disposable company before importing.
2. In TallyPrime, open **Alt+O → Import → Configuration**.
3. Open **Alt+O → Import → Transactions**.
4. Select `bankverto-tally-qa.xml` from the generated output folder and review the pre-import summary before proceeding.
5. Do not enable an option that ignores import errors. After import, inspect the Exceptions report and the generated `Tally.Imp` log. Any error or exception is a failed acceptance run; do not accept a partial import.
6. Open Day Book and verify the imported vouchers and ledger entries.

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
2. Set **Overwrite voucher when a voucher with the same GUID exists** to **Yes**. TallyHelp documents that importing the same voucher into the same company with this option set to No creates a duplicate; setting it to Yes overwrites the existing voucher.
3. Import the exact same `bankverto-tally-qa.xml` file again into the same disposable company.
4. Re-open Day Book and Statistics.

Pass only if the company still contains six vouchers total, with the same 3 Payment / 2 Receipt / 1 Contra distribution, no duplicate vouchers, no import exceptions, and the same ledger totals and bill allocations. The generated XML carries stable per-transaction identifiers; this real import confirms that the installed TallyPrime release accepts them and applies its same-GUID overwrite behavior.

## 5. Separate TallyPrime Excel voucher acceptance

The Excel option is a separate product format and must not be marked as imported just because the workbook opens in Excel. TallyPrime supports user-defined Excel import through mapping templates, but TallyHelp says bank transactions are not imported through the generic Excel-import feature; bank-statement reconciliation uses the separate Bank Statements workflow. BankVerto's workbook contains voucher rows, not a raw bank-statement file.

1. Use a second fresh disposable company, or restore a clean backup of the XML test company before this test.
2. In TallyPrime, create a user-defined voucher mapping template for `bankverto-tally-qa.xlsx`. Map the voucher date, voucher type, voucher number, ledger name, ledger amount, debit/credit side, narration, instrument number/date, bill reference/type, and bill amount columns.
3. Configure multiple ledger details across rows where the workbook represents one voucher with multiple ledger entries. TallyHelp documents a multiple-rows ledger-detail mapping option for vouchers with multiple ledger allocations.
4. Import the workbook and verify the same six vouchers, exact amounts, bill allocations, and bank allocations. Capture every exception and any field that TallyPrime does not map.
5. Repeat the import of the identical workbook into the same disposable company. Record whether TallyPrime overwrites the same vouchers or creates duplicates. Do not claim XLSX re-import safety unless the voucher count remains six and all values remain unchanged.

If the workbook cannot be imported accurately through the supported mapping workflow, the product copy should describe it as an Excel workbook for review/export rather than implying direct TallyPrime import. Keep the XML result and Excel result as separate acceptance outcomes.

## 6. Evidence required to close the acceptance item

Record the following using synthetic data only:

- TallyPrime release/version and operating system.
- Disposable company name and confirmation it was freshly created.
- XML first-import created/altered/ignored/error/exception counts.
- XML second-import created/altered/ignored/error/exception counts.
- XML Day Book voucher count before and after the second import.
- Excel mapping-template name, first-import counts, repeat-import counts, and whether duplicates appeared.
- Confirmation of the two bill references and bank allocations.
- Any Tally.Imp error text and the relevant synthetic XML fragment if the test fails.

Acceptance is **pending** until the adult operator records a clean XML first import and repeat import. The separate Excel format remains pending until its mapping and repeat-import behavior are verified too. Unit tests, XML parsing, and a successful website build do not substitute for either real TallyPrime test.

## References

- [TallyHelp: Import Data from XML or JSON](https://help.tallysolutions.com/import-data-from-xml-or-json/)
- [TallyHelp: Import Data FAQ, including unique voucher IDs, same-GUID overwrite, and the separate bank-statement workflow](https://help.tallysolutions.com/import-data-faq/)
- [TallyHelp: Understanding Import Data from Excel and mapping templates](https://help.tallysolutions.com/getting-started-with-importing-data-into-tallyprime/)
- [TallyHelp: XML Integration and message structure](https://help.tallysolutions.com/xml-integration/)