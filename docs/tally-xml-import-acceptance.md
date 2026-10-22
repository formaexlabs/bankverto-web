# Tally XML import acceptance gate

**Experimental — disposable test companies only.** On 22 October 2026 the owner accepted keeping Tally XML experimental for limited beta while actual first-import and re-import observations remain pending. Do not claim production-book compatibility or duplicate prevention. See `native-export-beta-decision-2026-10-22.md`; the checks below remain unverified.

Bankverto exports **INR Payment and Receipt vouchers** only, from a selected client in a CA workspace with ledger mapping entitlement. This is not a claim of live TallyPrime interoperability certification.

## Automated offline contract

`node tests/tally-xml-import-contract.mjs` runs inside every Vercel Web preview. It parses generated XML using an independent Python ElementTree implementation, verifies UTF-8, company and voucher/date tags, debit/credit sign conventions, exact `Decimal` ledger balancing, split allocations, and malformed XML character rejection. It also checks that download refuses unreviewed or incomplete rows.

## Required real TallyPrime acceptance

1. Create a disposable **test company** in a compatible TallyPrime environment. Add the exact bank, counterparty and split ledger names; never operate against live accounting books.
2. Use synthetic transactions only: one INR debit with two split allocations, one INR credit, multilingual merchant names, exact fractional values. Mark source checks as reviewed.
3. In CA workspace, select a single client and completed synthetic statement, specify that test company and bank ledger exactly, preview, then export the XML.
4. Import into the test company via TallyPrime's XML import facility. Record import's **CREATED, ALTERED, IGNORED, ERRORS, EXCEPTIONS** counts. HTTP success alone is not a success guarantee.
5. Confirm exact voucher date, type, narration, ledger mapping, amounts, debit/credit side, and bank-book balance. Check re-import behavior for duplicates before onboarding a paying CA.
6. Negative tests: unknown ledger, wrong company, non-INR transaction, unreviewed source, malformed XML and incompatible accounting version. Any mismatch blocks calling this compatible.
7. Export screenshots or a redacted test-only acceptance record. Do not upload client books or credentials to public test services.

## References

- https://help.tallysolutions.com/sample-xml/
- https://help.tallysolutions.com/article/DeveloperReference/integration-capabilities/case_study_1.htm
- https://help.tallysolutions.com/xml-integration/

The automated contract is **not** an actual import into TallyPrime. Live import verification requires an authorized test TallyPrime installation.
