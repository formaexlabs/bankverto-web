import AppNav from "./AppNav";
import LoadingSignal from "./LoadingSignal";
type Variant="dashboard"|"table"|"analytics"|"statement"|"ca"|"generic";
export default function RouteSkeleton({variant="generic",withNav=false}:{variant?:Variant;withNav?:boolean}){return <main className={`shell dashboard route-skeleton route-skeleton-${variant}`} role="status" aria-label="Loading page"><LoadingSignal/>{withNav&&<AppNav/>}<div aria-hidden="true"><div className="route-skeleton-heading"><span/><strong/><i/></div><div className="route-skeleton-grid"><div/><div/><div/><div/></div><div className="route-skeleton-panel"><b/><i/><i/><i/><i/></div></div><span className="sr-only">Loading page content…</span></main>}

export function AnalyticsRouteSkeleton() {
 return <RouteSkeleton variant="analytics"/>;
}
