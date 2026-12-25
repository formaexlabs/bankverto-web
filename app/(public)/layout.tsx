import { Suspense } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import "@/app/styles/public.css";
import PublicHeader, { type PublicHeaderSession } from "@/app/components/public/PublicHeader";
import PublicFooter from "@/app/components/public/PublicFooter";
import RouteProgress from "@/app/components/RouteProgress";

async function loadPublicHeaderSession(): Promise<PublicHeaderSession> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { signedIn: false };

    const [jar, { data: memberships, error: caError }] = await Promise.all([
      cookies(),
      supabase.rpc("get_user_ca_workspaces"),
    ]);
    const list =
      !caError && Array.isArray(memberships)
        ? (memberships as { workspace_id: string; role: string }[])
        : [];
    const requested = jar.get("bankverto_ca_workspace")?.value;
    const active = requested
      ? list.find((w) => w.workspace_id === requested)
      : list.find((w) => ["owner", "admin"].includes(w.role)) || list[0];

    return {
      signedIn: true,
      hasPersonal: true,
      caWorkspaceId: active?.workspace_id ?? null,
      caCount: list.length,
    };
  } catch {
    return { signedIn: false };
  }
}

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const session = await loadPublicHeaderSession();
  return (
    <div className="public-root">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Suspense fallback={null}>
        <RouteProgress />
      </Suspense>
      <PublicHeader session={session} />
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
