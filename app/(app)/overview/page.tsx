import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { loadPersonalOverview } from "@/lib/personal-overview";
import { indiaCalendarDate } from "@/lib/india";
import { formatCurrencyDecimal } from "@/lib/decimal-format";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";

export default async function PersonalOverviewPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: workspaceId } = await supabase.rpc("ensure_personal_workspace");
  if (!workspaceId) {
    return (
      <div className="workspace-card">
        <h1 className="caldera-compact-heading">Personal workspace unavailable</h1>
        <p>Refresh to retry loading your workspace.</p>
      </div>
    );
  }

  const settled = await Promise.allSettled([
    supabase.rpc("get_effective_personal_entitlements", { p_user_id: user.id }),
    supabase.rpc("get_monthly_personal_usage", { p_user_id: user.id }),
    supabase.from("transactions").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).neq("duplicate_candidate", true),
    supabase
      .from("documents")
      .select("id, original_filename, status, page_count, created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(5),
    loadPersonalOverview(supabase, user.id, workspaceId, indiaCalendarDate()),
  ]);
  const entitlements = settled[0].status === "fulfilled" ? settled[0].value?.data : null;
  const usage = settled[1].status === "fulfilled" ? settled[1].value?.data : null;
  const txCount = settled[2].status === "fulfilled" ? settled[2].value?.count ?? 0 : 0;
  const recentDocs = settled[3].status === "fulfilled" && Array.isArray(settled[3].value?.data) ? settled[3].value.data : [];
  const finance = settled[4].status === "fulfilled" && settled[4].value ? settled[4].value : { cashFlow: [], accounts: [] };
  const plan = Array.isArray(entitlements) ? entitlements[0] : entitlements;
  const usageRow = Array.isArray(usage) ? usage[0] : usage;
  const monthlyPages = Number(usageRow?.page_count || 0);
  const pageLimit = plan?.page_limit ?? 15;
  const pct = pageLimit > 0 ? Math.min(100, Math.round((monthlyPages / pageLimit) * 100)) : 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Header Card */}
      <div
        className="workspace-card"
        style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 16 }}
      >
        <div>
          <span className="caldera-chip-lemon" style={{ marginBottom: 8 }}>
            Personal Finance
          </span>
          <h1 className="caldera-compact-heading">Overview</h1>
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <CapsuleButton href="/upload" variant="primary">
            Upload Statement
          </CapsuleButton>
          <CapsuleButton href="/transactions" variant="outline">
            View Ledger
          </CapsuleButton>
        </div>
      </div>

      {/* Quota Meter + Summary Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
          gap: 16,
        }}
      >
        <div className="workspace-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>
            Monthly Page Quota ({plan?.plan_name ?? "Free"})
          </div>
          <div className="display-font tabular-nums" style={{ fontSize: 40, lineHeight: 1 }}>
            {monthlyPages} / {pageLimit ?? "∞"}
          </div>
          <div style={{ height: 8, background: "var(--color-canvas)", borderRadius: 800, overflow: "hidden" }}>
            <div style={{ width: `${pct}%`, height: "100%", background: "var(--color-orange)" }} />
          </div>
          <Link href="/upgrade" style={{ fontSize: 13, fontWeight: 700, color: "var(--color-orange)" }}>
            Manage plan &amp; limits →
          </Link>
        </div>

        <div className="workspace-card">
          <div style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)", marginBottom: 8 }}>
            This Month Net Movement
          </div>
          {finance.cashFlow && finance.cashFlow.length > 0 ? (
            finance.cashFlow.map((cf) => (
              <div key={cf.currency} style={{ marginBottom: 8 }}>
                <div className="display-font tabular-nums" style={{ fontSize: 36, lineHeight: 1 }}>
                  {formatCurrencyDecimal(cf.net_movement, cf.currency)}
                </div>
              </div>
            ))
          ) : (
            <div style={{ fontSize: 15, color: "var(--color-muted)" }}>No activity imported yet.</div>
          )}
        </div>

        <div className="workspace-card">
          <div style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)", marginBottom: 8 }}>
            Total Ledger Rows
          </div>
          <div className="display-font tabular-nums" style={{ fontSize: 40, lineHeight: 1 }}>
            {(txCount ?? 0).toLocaleString("en-IN")}
          </div>
          <Link href="/subscriptions" style={{ display: "inline-block", marginTop: 12, fontSize: 13, fontWeight: 700, color: "var(--color-orange)" }}>
            Check detected subscriptions →
          </Link>
        </div>
      </div>

      {/* Bank Accounts & Recent Statements */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16 }}>
        <div className="workspace-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <h2 className="display-font" style={{ fontSize: 28, margin: 0 }}>
              Your Accounts
            </h2>
            <Link href="/accounts" style={{ fontSize: 13, fontWeight: 700 }}>
              All accounts →
            </Link>
          </div>
          {finance.accounts && finance.accounts.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {finance.accounts.map((acc) => (
                <Link
                  key={acc.id}
                  href={`/accounts/${acc.id}`}
                  style={{
                    padding: "12px 16px",
                    borderRadius: 16,
                    background: "var(--color-canvas)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>{acc.name}</div>
                    <div style={{ fontSize: 12, color: "var(--color-muted)" }}>{acc.date ?? "No closing date"}</div>
                  </div>
                  <div className="tabular-nums" style={{ fontWeight: 700 }}>
                    {acc.balance !== null ? formatCurrencyDecimal(acc.balance, acc.currency) : "—"}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, color: "var(--color-muted)", fontSize: 14 }}>
              No bank accounts yet. Create one during upload or on the Accounts page.
            </p>
          )}
        </div>

        <div className="workspace-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <h2 className="display-font" style={{ fontSize: 28, margin: 0 }}>
              Recent Statements
            </h2>
            <Link href="/upload" style={{ fontSize: 13, fontWeight: 700, color: "var(--color-orange)" }}>
              + Upload
            </Link>
          </div>
          {recentDocs && recentDocs.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {recentDocs.map((doc) => (
                <Link
                  key={doc.id}
                  href={`/statements/${doc.id}`}
                  style={{
                    padding: "12px 16px",
                    borderRadius: 16,
                    background: "var(--color-canvas)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, overflowWrap: "anywhere" }}>{doc.original_filename}</div>
                    <div style={{ fontSize: 12, color: "var(--color-muted)" }}>{doc.page_count ?? "—"} {doc.page_count === 1 ? "page" : "pages"} · Open review →</div>
                  </div>
                  <span
                    className={`workspace-pill ${doc.status === "completed" ? "green" : doc.status === "failed" ? "red" : "lemon"}`}
                    style={{ flexShrink: 0 }}
                  >
                    {doc.status}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, color: "var(--color-muted)", fontSize: 14 }}>No statements uploaded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
