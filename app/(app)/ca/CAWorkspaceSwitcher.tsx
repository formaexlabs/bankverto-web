"use client";
import { useEffect, useState } from "react";
import { workspaceCookieValue } from "@/lib/ca-workspace-request";
import { useWorkspaceTransition } from "@/app/components/NavigationContext";

export default function CAWorkspaceSwitcher() {
  const [items, setItems] = useState<{ workspace_id: string; workspace_name: string }[]>([]);
  const [value, setValue] = useState("");
  const { setPendingWorkspaceMode } = useWorkspaceTransition();

  useEffect(() => {
    fetch("/api/ca/workspaces", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const x = d.workspaces || [];
        setItems(x);
        const q =
          new URLSearchParams(window.location.search).get("workspaceId") ||
          workspaceCookieValue(document.cookie);
        setValue(x.some((w: { workspace_id: string }) => w.workspace_id === q) ? q : x[0]?.workspace_id || "");
      })
      .catch(() => {});
  }, []);

  if (items.length < 2) return null;

  return (
    <label className="ca-workspace-switcher">
      <span>Practice</span>
      <select
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          setPendingWorkspaceMode("ca");
          document.cookie = `bankverto_ca_workspace=${encodeURIComponent(v)}; Path=/; SameSite=Lax; Secure`;
          const u = new URL(window.location.href);
          for (const key of ["clientId", "requestId", "page"]) u.searchParams.delete(key);
          u.searchParams.set("workspaceId", v);
          window.location.href = u.toString();
        }}
      >
        <option value="">Select</option>
        {items.map((x) => (
          <option key={x.workspace_id} value={x.workspace_id}>
            {x.workspace_name}
          </option>
        ))}
      </select>
    </label>
  );
}
