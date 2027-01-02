import { Suspense } from "react";
import "@/app/styles/public.css";
import PublicHeader from "@/app/components/public/PublicHeader";
import PublicFooter from "@/app/components/public/PublicFooter";
import RouteProgress from "@/app/components/RouteProgress";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="public-root">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Suspense fallback={null}>
        <RouteProgress />
      </Suspense>
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
