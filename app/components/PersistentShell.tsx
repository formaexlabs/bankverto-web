"use client";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import RouteProgress from "./RouteProgress";
import WorkspaceSidebar from "./workspace/WorkspaceSidebar";
import { isProtectedPage } from "@/lib/navigation";

export default function PersistentShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const showSidebar = isProtectedPage(pathname) && !pathname.startsWith("/workspaces");

  if (!showSidebar) {
    return (
      <div className="auth-stage">
        <Suspense fallback={null}>
          <RouteProgress />
        </Suspense>
        <main id="main-content" tabIndex={-1} style={{ width: "100%", display: "flex", justifyContent: "center" }}>
          {children}
        </main>
      </div>
    );
  }

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Suspense fallback={null}>
        <RouteProgress />
      </Suspense>
      <div className="workspace-shell">
        <WorkspaceSidebar />
        <main id="main-content" tabIndex={-1} className="workspace-main">
          {children}
        </main>
      </div>
    </>
  );
}
