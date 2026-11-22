import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {sanitizeAnalyticsPath} from "../lib/posthog-routing.ts";

test("marketing pages remain distinct without query-string collection", () => {
  assert.deepEqual(sanitizeAnalyticsPath("/"), {path: "/", workspace: "marketing"});
  assert.deepEqual(sanitizeAnalyticsPath("/pricing"), {path: "/pricing", workspace: "marketing"});
  assert.deepEqual(sanitizeAnalyticsPath("/features/pdf-bank-statement-converter"), {
    path: "/features/pdf-bank-statement-converter", workspace: "marketing",
  });
  assert.deepEqual(sanitizeAnalyticsPath("/features/unknown-converter"), {
    path: "/features", workspace: "marketing",
  });
});

test("dynamic financial and client routes cannot expose identifiers", () => {
  assert.deepEqual(sanitizeAnalyticsPath("/ca/workspaces/secret-id/clients/client-id"), {
    path: "/ca", workspace: "ca",
  });
  assert.deepEqual(sanitizeAnalyticsPath("/statements/document-123"), {
    path: "/statements", workspace: "personal",
  });
  assert.deepEqual(sanitizeAnalyticsPath("/transactions/statement-123/row-7"), {
    path: "/transactions", workspace: "personal",
  });
  assert.deepEqual(sanitizeAnalyticsPath("/settings/billing/profile-id"), {
    path: "/settings", workspace: "personal",
  });
});

test("sensitive routes are excluded rather than collected", () => {
  for (const path of [
    "/admin", "/admin/audit", "/auth/callback", "/api/documents/private-id",
    "/support/ticket-private-id", "/workspaces/private-id",
    "/billing/checkout/transaction-id", "/password-reset/token",
  ]) assert.equal(sanitizeAnalyticsPath(path), null, path);
});

test("collection requires explicit consent and never records person profiles or replay", () => {
  const source = readFileSync(new URL("../app/components/OptionalAnalytics.tsx", import.meta.url), "utf8");
  assert.match(source, /getItem\(CONSENT_KEY\) !== "granted"/);
  assert.match(source, /\$process_person_profile: false/);
  assert.match(source, /credentials: "omit"/);
  assert.doesNotMatch(source, /posthog\.identify|startSessionRecording|sessionRecording/);
});
