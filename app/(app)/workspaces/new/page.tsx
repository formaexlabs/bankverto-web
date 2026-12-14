import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ActionIcon from "@/app/components/ActionIcon";
import Brand from "../../../components/Brand";
import CreateWorkspace from "../CreateWorkspace";

export default async function NewWorkspacePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <div
      className="workspace-picker workspace-setup-page"
      style={{
        width: "100%",
        maxWidth: 680,
        margin: "0 auto",
        padding: "32px 20px",
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >
      <header
        className="workspace-card"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          background: "var(--color-panel)",
          border: "var(--border-hairline)",
          borderRadius: "var(--radius-app-panel)",
          padding: "16px 20px",
        }}
      >
        <Brand />
        <Link
          className="workspace-header-action capsule-btn capsule-outline"
          href="/workspaces?choose=1"
          style={{ minHeight: 44, padding: "8px 16px", fontSize: 13 }}
        >
          <span aria-hidden="true">
            <ActionIcon name="back" />
          </span>{" "}
          All workspaces
        </Link>
      </header>

      <section
        className="workspace-setup-panel workspace-card"
        style={{
          background: "var(--color-panel)",
          border: "var(--border-hairline)",
          borderRadius: "var(--radius-app-panel)",
          padding: "28px 24px",
          display: "flex",
          flexDirection: "column",
          gap: 20,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="workspace-pill violet" style={{ alignSelf: "flex-start" }}>
            Chartered Accountant Practice
          </span>
          <h1 className="caldera-compact-heading" style={{ margin: 0 }}>
            Set up your CA practice workspace
          </h1>
          <p style={{ margin: 0, color: "var(--color-muted)", fontSize: 15, lineHeight: 1.55 }}>
            Client records, bank statements, and exports stay isolated in this practice workspace. You can switch back to Personal Finance at any time.
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 12,
          }}
        >
          <div
            style={{
              padding: 14,
              borderRadius: "var(--radius-input)",
              border: "var(--border-hairline)",
              background: "#ffffff",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-violet)" }}>
              Selected · CA Practice
            </span>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Multi-client ledger &amp; Tally</span>
            <span style={{ fontSize: 13, color: "var(--color-muted)" }}>
              12-month FY strips, exception review, and TallyPrime XLSX/XML.
            </span>
          </div>
          <Link
            href="/overview"
            style={{
              padding: 14,
              borderRadius: "var(--radius-input)",
              border: "var(--border-hairline)",
              background: "var(--color-paper)",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-muted)" }}>
              Or switch to Personal Finance
            </span>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Personal ledger &amp; subscriptions</span>
            <span style={{ fontSize: 13, color: "var(--color-muted)" }}>
              Manage your own statements and exports instead.
            </span>
          </Link>
        </div>

        <CreateWorkspace />
      </section>
    </div>
  );
}
