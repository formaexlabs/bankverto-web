"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Upload, LayoutDashboard, Landmark, ListOrdered, Repeat, Sparkles, Users, FolderKanban, Menu, X } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { BrandMark } from "@/app/components/Brand";
import { TACTILE_SPRING } from "@/lib/motion";
import { useWorkspaceTransition } from "@/app/components/NavigationContext";

const PERSONAL_NAV = [
  { href: "/upload", label: "Upload", Icon: Upload },
  { href: "/dashboard", label: "Overview", Icon: LayoutDashboard },
  { href: "/accounts", label: "Accounts", Icon: Landmark },
  { href: "/transactions", label: "Transactions", Icon: ListOrdered },
  { href: "/subscriptions", label: "Subscriptions", Icon: Repeat },
  { href: "/upgrade", label: "Upgrade", Icon: Sparkles },
];

const CA_NAV = [
  { href: "/ca/upload", label: "Upload", Icon: Upload },
  { href: "/ca/clients", label: "Clients Overview", Icon: Users },
  { href: "/ca/upgrade", label: "Upgrade", Icon: Sparkles },
];

export default function WorkspaceSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const { pendingWorkspaceMode, setPendingWorkspaceMode } = useWorkspaceTransition();
  // A completed navigation clears the optimistic link highlight.
  const [sidebarPath, setSidebarPath] = useState(pathname);
  if (sidebarPath !== pathname) {
    setSidebarPath(pathname);
    setPendingHref(null);
  }
  const displayPath = pendingHref ?? pathname;
  const isCA = pendingWorkspaceMode
    ? pendingWorkspaceMode === "ca"
    : displayPath === "/ca" || displayPath.startsWith("/ca/");
  const clientMatch = displayPath.match(/^\/ca\/clients\/([0-9a-f-]{36})/i);
  const activeClientId = clientMatch?.[1] ?? null;

  const navItems = isCA
    ? [
        CA_NAV[0],
        CA_NAV[1],
        ...(activeClientId
          ? [{ href: `/ca/clients/${activeClientId}`, label: "Client Workspace", Icon: FolderKanban }]
          : []),
        CA_NAV[2],
      ]
    : PERSONAL_NAV;

  async function signOut() {
    try {
      await createClient().auth.signOut();
    } catch {
      // A network failure must not strand the user; the login route re-checks the session.
    }
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="workspace-sidebar" aria-label={isCA ? "CA Workspace navigation" : "Personal Finance navigation"}>
      <div className="workspace-sidebar-brand-row" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 6px" }}>
        <Link href={isCA ? "/ca/clients" : "/dashboard"} prefetch={true} className="brand-lockup" aria-label="Bankverto">
          <BrandMark />
          <span className="brand-word">Bankverto</span>
        </Link>
        <button
          type="button"
          className="workspace-sidebar-mobile-toggle"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? "Close workspace menu" : "Open workspace menu"}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X size={16} /> : <Menu size={16} />}
        </button>
      </div>

      {/* Strict Workspace Switcher Pill */}
      <div
        className="workspace-sidebar-switcher"
        style={{
          background: "var(--color-canvas)",
          borderRadius: 800,
          padding: 4,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 4,
        }}
      >
        <Link
          href="/dashboard"
          prefetch={true}
          onClick={() => {
            if (isCA || pathname !== "/dashboard") {
              setPendingWorkspaceMode("personal");
              setPendingHref("/dashboard");
            }
          }}
          style={{
            textAlign: "center",
            padding: "7px 8px",
            borderRadius: 800,
            fontSize: 13,
            fontWeight: 600,
            background: !isCA ? "var(--color-ink)" : "transparent",
            color: !isCA ? "var(--color-paper)" : "var(--color-ink)",
          }}
        >
          Personal
        </Link>
        <Link
          href="/ca/clients"
          onClick={() => {
            if (!isCA || pathname !== "/ca/clients") {
              setPendingWorkspaceMode("ca");
              setPendingHref("/ca/clients");
            }
          }}
          style={{
            textAlign: "center",
            padding: "7px 8px",
            borderRadius: 800,
            fontSize: 13,
            fontWeight: 600,
            background: isCA ? "var(--color-violet)" : "transparent",
            color: isCA ? "var(--color-paper)" : "var(--color-ink)",
          }}
        >
          CA Practice
        </Link>
      </div>

      <hr className="dotted-rule workspace-sidebar-divider" />

      <nav className={`workspace-sidebar-desktop-nav ${mobileOpen ? "is-open" : ""}`} style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
        {navItems.map(({ href, label, Icon }) => {
          const active =
            href === "/ca" || href === "/ca/clients"
              ? displayPath === href
              : displayPath === href || displayPath.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              prefetch={true}
              onClick={() => {
                setMobileOpen(false);
                if (pathname !== href) setPendingHref(href);
              }}
              aria-current={active ? "page" : undefined}
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 14px",
                borderRadius: 800,
                fontSize: 14,
                fontWeight: active ? 700 : 500,
                color: active ? "var(--color-paper)" : "var(--color-ink)",
                overflow: "hidden",
              }}
            >
              {active && (
                <motion.span
                  layoutId="workspace-nav-active-pill"
                  transition={TACTILE_SPRING}
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: 800,
                    background: isCA ? "var(--color-violet)" : "var(--color-orange)",
                    zIndex: 0,
                  }}
                />
              )}
              <Icon size={17} aria-hidden="true" style={{ position: "relative", zIndex: 1 }} />
              <span style={{ position: "relative", zIndex: 1 }}>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className={`workspace-sidebar-desktop-nav ${mobileOpen ? "is-open" : ""}`} style={{ borderTop: "1.5px dotted rgba(7,6,7,0.25)", paddingTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
        <Link href="/privacy" style={{ fontSize: 12, color: "var(--color-muted)", paddingLeft: 8 }}>
          Privacy &amp; Security
        </Link>
        <button
          type="button"
          onClick={signOut}
          style={{
            textAlign: "left",
            background: "transparent",
            border: "1.5px dotted var(--color-ink)",
            borderRadius: 800,
            padding: "8px 14px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Sign out
        </button>
      </div>
    </aside>
  );
}
