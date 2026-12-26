"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Upload, LayoutDashboard, Landmark, ListOrdered, Repeat, Sparkles, Users, FolderKanban, Globe, Settings, Menu, X } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { BrandMark } from "@/app/components/Brand";
import { ThemeToggle } from "@/app/components/ThemeToggle";
import { SPRING_MICRO } from "@/lib/motion";
import { useWorkspaceTransition } from "@/app/components/NavigationContext";

const PERSONAL_NAV = [
  { href: "/upload", label: "Upload", Icon: Upload },
  { href: "/dashboard", label: "Overview", Icon: LayoutDashboard },
  { href: "/accounts", label: "Accounts", Icon: Landmark },
  { href: "/transactions", label: "Transactions", Icon: ListOrdered },
  { href: "/subscriptions", label: "Subscriptions", Icon: Repeat },
  { href: "/upgrade", label: "Upgrade", Icon: Sparkles },
  { href: "/settings", label: "Settings", Icon: Settings },
];

const CA_NAV = [
  { href: "/ca/upload", label: "Upload", Icon: Upload },
  { href: "/ca/clients", label: "Clients", Icon: Users },
  { href: "/ca/portal", label: "Client Portal", Icon: Globe },
  { href: "/ca/upgrade", label: "Upgrade", Icon: Sparkles },
  { href: "/ca/settings", label: "Settings", Icon: Settings },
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
        CA_NAV[3],
        CA_NAV[4],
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
      <div className="workspace-sidebar-brand-row">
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
      <div className="workspace-sidebar-switcher">
        <Link
          href="/dashboard"
          prefetch={true}
          className={`workspace-sidebar-switcher-link${!isCA ? " is-personal-active" : ""}`}
          onClick={() => {
            if (isCA || pathname !== "/dashboard") {
              setPendingWorkspaceMode("personal");
              setPendingHref("/dashboard");
            }
          }}
        >
          {!isCA && (
            <motion.span
              layoutId="workspace-switcher-thumb"
              transition={SPRING_MICRO}
              className="workspace-sidebar-switcher-thumb is-personal"
              aria-hidden="true"
            />
          )}
          <span className="workspace-sidebar-switcher-label">Personal</span>
        </Link>
        <Link
          href="/ca/clients"
          className={`workspace-sidebar-switcher-link${isCA ? " is-ca-active" : ""}`}
          onClick={() => {
            if (!isCA || pathname !== "/ca/clients") {
              setPendingWorkspaceMode("ca");
              setPendingHref("/ca/clients");
            }
          }}
        >
          {isCA && (
            <motion.span
              layoutId="workspace-switcher-thumb"
              transition={SPRING_MICRO}
              className="workspace-sidebar-switcher-thumb is-ca"
              aria-hidden="true"
            />
          )}
          <span className="workspace-sidebar-switcher-label">CA Practice</span>
        </Link>
      </div>

      <hr className="dotted-rule workspace-sidebar-divider" />

      <nav className={`workspace-sidebar-desktop-nav workspace-sidebar-nav ${mobileOpen ? "is-open" : ""}`}>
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
              className={`workspace-sidebar-nav-link${active ? " is-active" : ""}`}
            >
              {active && (
                <motion.span
                  layoutId="workspace-nav-active-pill"
                  transition={SPRING_MICRO}
                  className={`workspace-sidebar-nav-pill${isCA ? " is-ca" : ""}`}
                />
              )}
              <Icon size={17} aria-hidden="true" className="workspace-sidebar-nav-content" />
              <span className="workspace-sidebar-nav-content">{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className={`workspace-sidebar-desktop-nav workspace-sidebar-footer ${mobileOpen ? "is-open" : ""}`}>
        <div className="workspace-sidebar-footer-bar">
          <ThemeToggle variant="sidebar" />
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={SPRING_MICRO}
            onClick={signOut}
            className="workspace-sidebar-signout"
          >
            Sign out
          </motion.button>
        </div>
      </div>
    </aside>
  );
}
