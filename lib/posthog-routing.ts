/** Privacy allowlist for public product analytics; never log a raw dynamic path. */
export type AnalyticsPage = {
  path: string;
  workspace: "marketing" | "personal" | "ca";
};

const PUBLIC_PAGES = new Set([
  "/", "/features", "/pricing", "/personal-finance", "/accountant-workspace",
  "/signup", "/login", "/contact", "/privacy", "/cookies", "/terms",
  "/subprocessors", "/refunds", "/policies",
  "/features/pdf-bank-statement-converter",
  "/features/image-bank-statement-converter",
  "/features/bank-export-converter",
  "/features/bank-statement-to-tally-xml",
  "/personal-finance/subscription-tracker",
  "/personal-finance/ai-money-assistant",
]);
const PERSONAL_PAGES = new Set([
  "/dashboard", "/upload", "/statements", "/transactions", "/accounts",
  "/analytics", "/budgets", "/reports", "/settings",
]);

export function sanitizeAnalyticsPath(pathname: string): AnalyticsPage | null {
  const path = pathname.replace(/\/$/, "") || "/";
  if (PUBLIC_PAGES.has(path)) return {path, workspace: "marketing"};
  if (path === "/ca" || path.startsWith("/ca/")) return {path: "/ca", workspace: "ca"};
  for (const name of PERSONAL_PAGES) {
    if (path === name || path.startsWith(name + "/"))
      return {path: name, workspace: "personal"};
  }
  if (path.startsWith("/features/")) return {path: "/features", workspace: "marketing"};
  if (path.startsWith("/personal-finance/"))
    return {path: "/personal-finance", workspace: "marketing"};
  return null; // Admin, support tickets, account-specific URLs, callbacks and APIs.
}
