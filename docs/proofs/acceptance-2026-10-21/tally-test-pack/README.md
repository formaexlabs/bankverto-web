# Bankverto external Tally acceptance

This pack contains synthetic data only. The voucher XML was generated using
Bankverto's actual `prepareVouchers` and `tallyXml` functions. XML parsing and
exact balancing are verified; import into TallyPrime is still pending.

Use your existing disposable test company, with an accounting period including
1 April 2026. No real books are needed. The default company name in the files is
`Bankverto Acceptance Test`. To use your existing company, run
`Set-TestCompany.ps1` in Windows PowerShell and enter its exact name. Alternatively,
change only the `SVCURRENTCOMPANY` element in both XML files using an XML editor.
Do not weaken Windows execution policies to run the helper; manual editing works.

1. In the test company, use **Alt+O → Masters** to import `01-test-ledgers.xml`.
   It contains four uniquely prefixed test ledgers, with zero opening balances.
2. Use **Alt+O → Transactions** to import `02-vouchers.xml`.
3. Check import statistics, the Exceptions report, Day Book, and Bank Book.
   Record your TallyPrime version and company accounting period.

Expected results for a first import into clean test ledgers:

| Check | Expected |
|---|---|
| Test ledgers | 4 created |
| Vouchers | 2 created; 0 altered |
| Errors / exceptions | 0 / 0 |
| Voucher date | 1 April 2026 |
| Payment | INR 15.75 |
| Payment allocations | Travel & Expenses 10.25; Staff Welfare 5.50 |
| Receipt | INR 100.25 to Other Income |
| Net movement in BV Test Bank | Debit INR 84.50 |
| Narrations | Hindi and accented Latin text, literal `&`, `<`, `>` preserved |

The sign convention in Tally XML uses negative numbers for debit entries. The
bank receives a 100.25 debit for the Receipt and a 15.75 credit for the Payment.
Every voucher balances independently to exactly zero.

Record a second import's behavior separately. Total vouchers must stay at two
for a duplicate-safe outcome; otherwise report the observed increase and the
configured overwrite behavior. Do not assume REMOTEID alone establishes this.

Also record the response to a missing ledger and a non-existent company in
separate disposable tests. No negative files are imported automatically.

Return these facts: TallyPrime version; ledger created/altered/error counts;
voucher created/altered/error/exception counts; bank net movement; Unicode
result; second-import voucher total. These observations close the external
acceptance gate; an HTTP success or XML parser result does not close it.

Official import instructions verified 21 October 2026:
https://help.tallysolutions.com/import-data-from-xml-or-json/
