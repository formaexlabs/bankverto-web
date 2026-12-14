"use client";
import { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import RouteProgress from "./RouteProgress";
import RouteSkeleton from "./RouteSkeleton";
import WorkspaceSidebar from "./workspace/WorkspaceSidebar";
import {
  WorkspaceTransitionContext,
  type PendingWorkspaceMode,
} from "./NavigationContext";
import { isProtectedPage } from "@/lib/navigation";

export default function PersistentShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [pendingWorkspaceMode, setPendingWorkspaceMode] =
    useState<PendingWorkspaceMode>(null);

  useEffect(() => {
    setPendingWorkspaceMode(null);
  }, [pathname]);

  const showSidebar = isProtectedPage(pathname) && !pathname.startsWith("/workspaces");

  if (!showSidebar) {
    return (
      <WorkspaceTransitionContext.Provider
        value={{ pendingWorkspaceMode, setPendingWorkspaceMode }}
      >
        <div className="auth-stage">
          <Suspense fallback={null}>
            <RouteProgress />
          </Suspense>
          <main
            id="main-content"
            tabIndex={-1}
            style={{ width: "100%", display: "flex", justifyContent: "center" }}
          >
            {children}
          </main>
        </div>
      </WorkspaceTransitionContext.Provider>
    );
  }

  return (
    <WorkspaceTransitionContext.Provider
      value={{ pendingWorkspaceMode, setPendingWorkspaceMode }}
    >
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Suspense fallback={null}>
        <RouteProgress />
      </Suspense>
      <div className="workspace-shell">
        <WorkspaceSidebar />
        <main id="main-content" tabIndex={-1} className="workspace-main">
          {pendingWorkspaceMode ? (
            <RouteSkeleton
              variant={pendingWorkspaceMode === "ca" ? "ca" : "dashboard"}
            />
          ) : (
            children
          )}
        </main>
      </div>
    </WorkspaceTransitionContext.Provider>
  );
}
