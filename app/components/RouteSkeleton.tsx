import AppNav from "./AppNav";
import LoadingSignal from "./LoadingSignal";

type Variant = "dashboard" | "table" | "analytics" | "statement" | "ca" | "generic";

/**
 * Route skeletons pulse one wrapper's opacity (compositor-only) instead of
 * repainting a full-width gradient on every block. Blocks are flat fills.
 * Reduced-motion users get a static, fully visible placeholder.
 */
const SKELETON_CSS = `
.rs-pulse{animation:rs-skeleton-pulse 1.4s ease-in-out infinite alternate}
.rs-block{display:block;border-radius:8px;background:rgba(40,35,31,.08)}
.rs-kpi{min-height:92px}
.rs-body-panel{min-height:220px;gap:14px}
.rs-line{height:14px}
.rs-kicker{width:110px;height:11px}
.rs-title{width:44%;height:26px}
.rs-subtitle{width:62%;height:13px}
@keyframes rs-skeleton-pulse{from{opacity:1}to{opacity:.55}}
@media (prefers-reduced-motion:reduce){.rs-pulse{animation:none;opacity:1}}
`;

export default function RouteSkeleton({
  variant = "generic",
  withNav = false,
}: {
  variant?: Variant;
  withNav?: boolean;
}) {
  return (
    <div
      className={`caldera-loading-shell caldera-loading-${variant}`}
      role="status"
      aria-label="Loading"
    >
      <style>{SKELETON_CSS}</style>
      <LoadingSignal />
      {withNav && <AppNav />}
      <div className="caldera-skeleton-wrap rs-pulse" aria-hidden="true">
        <div className="caldera-skeleton-panel">
          <div className="rs-block rs-kicker" />
          <div className="rs-block rs-title" />
          <div className="rs-block rs-subtitle" />
        </div>

        <div className="caldera-skeleton-kpis">
          <div className="caldera-skeleton-panel rs-kpi" />
          <div className="caldera-skeleton-panel rs-kpi" />
          <div className="caldera-skeleton-panel rs-kpi" />
        </div>

        <div className="caldera-skeleton-panel rs-body-panel">
          <div className="rs-block rs-line" style={{ width: "36%" }} />
          <div className="rs-block rs-line" style={{ width: "100%" }} />
          <div className="rs-block rs-line" style={{ width: "92%" }} />
          <div className="rs-block rs-line" style={{ width: "78%" }} />
        </div>
      </div>
      <span className="sr-only">Loading page content…</span>
    </div>
  );
}

export function AnalyticsRouteSkeleton() {
  return <RouteSkeleton variant="analytics" />;
}
