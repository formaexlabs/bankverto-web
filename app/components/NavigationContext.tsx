"use client";
import { createContext, useContext } from "react";

// Pages can keep their standalone navigation while the persistent shell owns
// the single active instance during application transitions.
export const NavigationContext = createContext(false);

export type PendingWorkspaceMode = "personal" | "ca" | null;

export const WorkspaceTransitionContext = createContext<{
  pendingWorkspaceMode: PendingWorkspaceMode;
  setPendingWorkspaceMode: (mode: PendingWorkspaceMode) => void;
}>({
  pendingWorkspaceMode: null,
  setPendingWorkspaceMode: () => {},
});

export function useWorkspaceTransition() {
  return useContext(WorkspaceTransitionContext);
}
