import assert from "node:assert/strict";
import {
  BROKERAGE_RAIL,
  LOAN_EMI_RAIL,
  MERCHANT_CANCEL_GUIDES,
  NACH_RAIL,
  RECURRING_DEBIT_RAIL,
  UPI_AUTOPAY_RAIL,
  buildCancellationDraft,
  buildCancellationMailto,
  classifyRecurringItem,
  computeExpectedEndDate,
  evaluateCancellationStatus,
  getCancelGuide,
  resolveRecurringRail,
} from "../lib/subscriptions/cancel-guides.ts";

// Playbook size and shape
assert.ok(MERCHANT_CANCEL_GUIDES.length >= 30 && MERCHANT_CANCEL_GUIDES.length <= 60, "30-60 Indian merchant guides");
for (const entry of MERCHANT_CANCEL_GUIDES) {
  assert.ok(entry.steps.length >= 3 && entry.steps.length <= 4, `${entry.id} has 3-4 steps`);
  if (entry.billingUrl) assert.ok(entry.billingUrl.startsWith("https://"), `${entry.id} billingUrl is HTTPS`);
}

// Classification
assert.equal(classifyRecurringItem("Zerodha Broking"), "brokerage_transfer");
assert.equal(classifyRecurringItem("Fyers Securities"), "brokerage_transfer");
assert.equal(classifyRecurringItem("Groww"), "brokerage_transfer");
assert.equal(classifyRecurringItem("Dhanlaxmi Bank"), "unknown_recurring", "anchored brokerage regex avoids false match");
assert.equal(classifyRecurringItem("HDFC Home Loan EMI"), "loan_emi");
assert.equal(classifyRecurringItem("Bajaj Finserv"), "loan_emi");
assert.equal(classifyRecurringItem("Netflix"), "subscription");
assert.equal(classifyRecurringItem("Acme Local Club"), "unknown_recurring");

// Rail resolution (must NOT default generic EMI/loan debits to UPI AutoPay)
assert.equal(resolveRecurringRail("Zerodha Broking", "brokerage_transfer", null, ""), BROKERAGE_RAIL);
assert.equal(resolveRecurringRail("HDFC Home Loan EMI", "loan_emi", null, "MONTHLY EMI DEBIT"), LOAN_EMI_RAIL);
assert.equal(resolveRecurringRail("HDFC Home Loan EMI", "loan_emi", "UPI AutoPay", "MONTHLY EMI DEBIT"), LOAN_EMI_RAIL);
assert.equal(resolveRecurringRail("HDFC Home Loan EMI", "loan_emi", null, "NACH DEBIT UMRN 123"), NACH_RAIL);
assert.equal(resolveRecurringRail("Acme Local Club", "unknown_recurring", null, "MONTHLY DEBIT"), RECURRING_DEBIT_RAIL);
assert.equal(resolveRecurringRail("Netflix", "subscription", null, "UPI AutoPay Mandate"), UPI_AUTOPAY_RAIL);

// Merchant guide lookup & rail fallbacks
assert.equal(getCancelGuide("Netflix", UPI_AUTOPAY_RAIL).id, "netflix");
assert.equal(getCancelGuide("Unknown Merchant", UPI_AUTOPAY_RAIL).id, "rail-upi-autopay");
assert.equal(getCancelGuide("Unknown Merchant", "Card SI / recurring").id, "rail-card-si");
assert.equal(getCancelGuide("Unknown Merchant", NACH_RAIL).id, "rail-enach");

// Cancellation draft excludes sensitive IDs and formats cleanly
const draft = buildCancellationDraft({
  merchantName: "Netflix",
  amount: "649.00",
  currency: "INR",
  billingCycle: "monthly",
  lastChargedAt: "2026-12-01",
});
assert.ok(draft.text.includes("Netflix"));
assert.ok(draft.text.includes("INR 649.00"));
assert.ok(draft.text.includes("2026-12-01"));
assert.ok(draft.text.includes("monthly"));
const mailto = buildCancellationMailto({ supportEmail: undefined }, draft);
assert.ok(mailto.startsWith("mailto:?subject="));

// Verification state machine
assert.equal(computeExpectedEndDate("2026-12-01", "monthly"), "2026-12-31");
assert.equal(computeExpectedEndDate("2026-12-01", "quarterly"), "2027-03-01");
assert.equal(computeExpectedEndDate("2026-12-01", "yearly"), "2027-12-01");

assert.deepEqual(
  evaluateCancellationStatus({
    status: "cancel_requested",
    billingCycle: "monthly",
    cancelRequestedAt: "2026-12-10T05:00:00Z",
    expectedEndDate: "2026-12-31",
    matchingDebitDatesAfterRequest: ["2027-01-02"],
    latestCompletedStatementPeriodEnd: "2027-02-05",
  }),
  { status: "charged_again", chargedAgainAt: "2027-01-02" },
);

assert.deepEqual(
  evaluateCancellationStatus({
    status: "cancel_requested",
    billingCycle: "monthly",
    cancelRequestedAt: "2026-12-10T05:00:00Z",
    expectedEndDate: "2026-12-31",
    matchingDebitDatesAfterRequest: ["2026-12-10"],
    latestCompletedStatementPeriodEnd: "2027-01-30",
  }),
  { status: "verified_stopped", chargedAgainAt: null },
);

assert.deepEqual(
  evaluateCancellationStatus({
    status: "cancel_requested",
    billingCycle: "monthly",
    cancelRequestedAt: "2026-12-10T05:00:00Z",
    expectedEndDate: "2026-12-31",
    matchingDebitDatesAfterRequest: [],
    latestCompletedStatementPeriodEnd: "2027-01-15",
  }),
  { status: "cancel_requested", chargedAgainAt: null },
);

console.log("PASS cancel guides, classification, rail labels, and status transitions");
