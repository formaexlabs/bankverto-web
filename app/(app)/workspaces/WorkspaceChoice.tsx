"use client";

import Link from "next/link";
import ActionIcon from "@/app/components/ActionIcon";

export default function WorkspaceChoice({
  workspace,
}: {
  workspace: { workspace_id: string; workspace_name: string; role: string };
}) {
  const href = `/ca/clients?workspaceId=${encodeURIComponent(workspace.workspace_id)}`;
  return (
    <Link
      className="workspace-choice workspace-card ca-choice"
      href={href}
      onClick={() => {
        document.cookie = `bankverto_ca_workspace=${encodeURIComponent(workspace.workspace_id)}; Path=/; SameSite=Lax; Secure`;
      }}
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
        CA Practice · {workspace.role}
      </span>
      <h2 className="display-font" style={{ fontSize: 28, lineHeight: 1.08, margin: 0 }}>
        {workspace.workspace_name || "CA workspace"}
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
        <li>Isolated client folders &amp; 12-month Apr–Mar FY strips</li>
        <li>PDF snippet proof &amp; exception review queue</li>
        <li>TallyPrime XLSX &amp; XML ledger exports</li>
      </ul>
      <span className="choice-action" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6 }}>
        Open practice <span aria-hidden="true"><ActionIcon name="external" /></span>
      </span>
    </Link>
  );
}
