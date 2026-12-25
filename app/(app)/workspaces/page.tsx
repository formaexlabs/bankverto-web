import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { workspaceResumeDestination } from "@/lib/workspace-resume";
import ActionIcon from "@/app/components/ActionIcon";
import Brand from "../../components/Brand";
import WorkspaceChoice from "./WorkspaceChoice";

type CAWorkspace = { workspace_id: string; workspace_name: string; role: string };

export default async function WorkspacesPage({
  searchParams,
}: {
  searchParams: Promise<{ choose?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: personalId, error: personalError }, { data: ca, error: caError }] =
    await Promise.all([
      supabase.rpc("ensure_personal_workspace"),
      supabase.rpc("get_user_ca_workspaces"),
    ]);

  const [jar, query] = await Promise.all([cookies(), searchParams]);
  const destination = workspaceResumeDestination(
    jar.get("bankverto_last_workspace")?.value,
    personalError ? null : personalId,
    jar.get("bankverto_ca_workspace")?.value,
    caError ? [] : ca || [],
    query.choose === "1"
  );
  if (destination) redirect(destination);

  const caList: CAWorkspace[] = ca || [];

  return (
    <div
      className="workspace-picker"
      style={{
        width: "100%",
        maxWidth: 920,
        margin: "0 auto",
        paddingTop: "calc(32px + var(--safe-top))",
        paddingRight: "max(20px, var(--safe-right))",
        paddingBottom: "calc(32px + var(--safe-bottom))",
        paddingLeft: "max(20px, var(--safe-left))",
        display: "flex",
        flexDirection: "column",
        gap: 20,
        fontFamily: "var(--font-ui)",
      }}
    >
      <header
        className="workspace-card"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 16,
          background: "var(--color-panel)",
          border: "var(--border-hairline)",
          borderRadius: "var(--radius-app-panel)",
          padding: "16px 20px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Brand />
          <span className="caldera-chip-lemon">Workspaces</span>
        </div>
        <Link
          className="workspace-header-action capsule-btn capsule-outline"
          style={{ minHeight: 44, padding: "8px 16px", fontSize: 13 }}
          href="/upgrade"
        >
          Plans &amp; billing{" "}
          <span aria-hidden="true">
            <ActionIcon name="external" />
          </span>
        </Link>
      </header>

      <section
        className="workspace-card"
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
          background: "var(--color-panel)",
          border: "var(--border-hairline)",
          borderRadius: "var(--radius-app-panel)",
          padding: "24px",
        }}
      >
        <div className="workspace-picker-heading">
          <h1 className="caldera-compact-heading" style={{ margin: "0 0 6px" }}>
            Choose a workspace
          </h1>
          <p style={{ margin: 0, color: "var(--color-muted)", fontSize: 15 }}>
            Switch between your Personal Finance ledger and Chartered Accountant practices.
          </p>
        </div>
        {caList.length > 0 ? (
          <Link
            className="capsule-btn capsule-primary"
            href="/workspaces/new"
            style={{ minHeight: 44 }}
          >
            Create another CA workspace <ActionIcon name="external" />
          </Link>
        ) : null}
      </section>

      <div
        className="workspace-picker-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 16,
        }}
      >
        {personalId ? (
          <Link
            className="workspace-choice workspace-card personal-choice"
            href="/dashboard"
            style={{
              background: "var(--color-surface-1)",
              border: "var(--border-hairline)",
              borderRadius: "var(--radius-app-panel)",
              padding: 24,
              display: "flex",
              flexDirection: "column",
              gap: 12,
              color: "var(--color-ink)",
            }}
          >
            <span className="workspace-pill lemon" style={{ alignSelf: "flex-start" }}>
              Personal Finance
            </span>
            <h2 className="display-font" style={{ fontSize: 28, lineHeight: 1.08, margin: 0 }}>
              Personal finance
            </h2>
            <ul
              style={{
                margin: 0,
                paddingLeft: 18,
                display: "flex",
                flexDirection: "column",
                gap: 6,
                fontSize: 14,
                color: "var(--color-muted)",
                flex: 1,
              }}
            >
              <li>Upload bank PDFs, CSVs, and spreadsheets</li>
              <li>Plain-English narrations &amp; recurring subscriptions</li>
              <li>Export verified CSV &amp; XLSX transaction ledgers</li>
            </ul>
            <span
              className="choice-action"
              style={{ minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              Open personal workspace{" "}
              <span aria-hidden="true">
                <ActionIcon name="external" />
              </span>
            </span>
          </Link>
        ) : (
          <div
            className="workspace-choice workspace-card workspace-unavailable"
            style={{
              background: "var(--color-panel)",
              border: "var(--border-hairline)",
              borderRadius: "var(--radius-app-panel)",
              padding: 24,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <span className="workspace-pill grey" style={{ alignSelf: "flex-start" }}>
              Personal Finance
            </span>
            <h2 className="display-font" style={{ fontSize: 28, lineHeight: 1.08, margin: 0 }}>
              We couldn’t open this space.
            </h2>
            <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)" }}>
              Refresh this page to retry. Your data is still private.
            </p>
            <span className="status warn">
              {personalError ? "Workspace setup could not finish." : "Workspace unavailable."}
            </span>
          </div>
        )}

        {caList.map((w) => (
          <WorkspaceChoice key={w.workspace_id} workspace={w} />
        ))}

        {!caError && caList.length === 0 ? (
          <Link
            className="workspace-choice workspace-card practice-setup"
            href="/workspaces/new"
            style={{
              background: "var(--color-panel)",
              border: "var(--border-hairline)",
              borderRadius: "var(--radius-app-panel)",
              padding: 24,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <span className="workspace-pill violet" style={{ alignSelf: "flex-start" }}>
              Chartered Accountant Practice
            </span>
            <h2 className="display-font" style={{ fontSize: 28, lineHeight: 1.08, margin: 0 }}>
              Create a CA practice
            </h2>
            <ul
              style={{
                margin: 0,
                paddingLeft: 18,
                display: "flex",
                flexDirection: "column",
                gap: 6,
                fontSize: 14,
                color: "var(--color-muted)",
                flex: 1,
              }}
            >
              <li>Separate client folders &amp; 12-month Apr–Mar FY strips</li>
              <li>PDF snippet proof &amp; exception review queue</li>
              <li>TallyPrime XLSX &amp; XML accounting exports</li>
            </ul>
            <span
              className="choice-action"
              style={{ minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              Set up CA workspace{" "}
              <span aria-hidden="true">
                <ActionIcon name="external" />
              </span>
            </span>
          </Link>
        ) : null}
      </div>

      {caError ? (
        <p className="status warn" role="alert">
          CA workspaces could not load. Refresh to try again.
        </p>
      ) : null}
    </div>
  );
}
