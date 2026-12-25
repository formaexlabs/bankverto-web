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
    <div className="workspace-picker workspace-setup-page ws-setup-page">
      <header className="workspace-card ws-setup-header">
        <Brand />
        <Link
          className="workspace-header-action capsule-btn capsule-outline ws-setup-back"
          href="/workspaces?choose=1"
        >
          <span aria-hidden="true">
            <ActionIcon name="back" />
          </span>{" "}
          All workspaces
        </Link>
      </header>

      <section className="workspace-setup-panel workspace-card ws-setup-panel">
        <div className="ws-setup-intro">
          <span className="workspace-pill violet" style={{ alignSelf: "flex-start" }}>
            Chartered Accountant Practice
          </span>
          <h1 className="caldera-compact-heading">
            Set up your CA practice workspace
          </h1>
          <p>
            Client records, bank statements, and exports stay isolated in this practice workspace. You can switch back to Personal Finance at any time.
          </p>
        </div>

        <div className="ws-setup-grid">
          <div className="ws-setup-option">
            <span className="ws-setup-option-kicker">
              Selected · CA Practice
            </span>
            <span className="ws-setup-option-title">Multi-client ledger &amp; Tally</span>
            <span className="ws-setup-option-desc">
              12-month FY strips, exception review, and TallyPrime XLSX/XML.
            </span>
          </div>
          <Link href="/overview" className="ws-setup-option is-alt">
            <span className="ws-setup-option-kicker is-muted">
              Or switch to Personal Finance
            </span>
            <span className="ws-setup-option-title">Personal ledger &amp; subscriptions</span>
            <span className="ws-setup-option-desc">
              Manage your own statements and exports instead.
            </span>
          </Link>
        </div>

        <CreateWorkspace />
      </section>
    </div>
  );
}
