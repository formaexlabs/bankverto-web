import AppNav from "./AppNav";
import LoadingSignal from "./LoadingSignal";

type Variant = "dashboard" | "table" | "analytics" | "statement" | "ca" | "generic";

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
      <LoadingSignal />
      {withNav && <AppNav />}
      <div className="caldera-skeleton-wrap" aria-hidden="true">
        <div className="caldera-skeleton-panel">
          <div className="caldera-skeleton-line caldera-skeleton-kicker" />
          <div className="caldera-skeleton-line caldera-skeleton-title" />
          <div className="caldera-skeleton-line caldera-skeleton-subtitle" />
        </div>

        <div className="caldera-skeleton-kpis">
          <div className="caldera-skeleton-panel caldera-skeleton-kpi" />
          <div className="caldera-skeleton-panel caldera-skeleton-kpi" />
          <div className="caldera-skeleton-panel caldera-skeleton-kpi" />
        </div>

        <div className="caldera-skeleton-panel caldera-skeleton-body">
          <div className="caldera-skeleton-line" style={{ width: "36%" }} />
          <div className="caldera-skeleton-line" style={{ width: "100%" }} />
          <div className="caldera-skeleton-line" style={{ width: "92%" }} />
          <div className="caldera-skeleton-line" style={{ width: "78%" }} />
        </div>
      </div>
      <span className="sr-only">Loading page content…</span>
    </div>
  );
}

export function AnalyticsRouteSkeleton() {
  return <RouteSkeleton variant="analytics" />;
}
