import AppNav from "./AppNav";
import LoadingSignal from "./LoadingSignal";
type Variant="dashboard"|"table"|"analytics"|"statement"|"ca"|"generic";
export default function RouteSkeleton({variant="generic",withNav=false}:{variant?:Variant;withNav?:boolean}){
 return (
  <main className={`shell dashboard caldera-loading-shell caldera-loading-${variant}`} role="status" aria-label="Loading">
   <LoadingSignal/>
   {withNav&&<AppNav/>}
   <div className="caldera-loading-card" aria-hidden="true">
    <span className="caldera-loading-dot"/>
    <span>Loading…</span>
   </div>
   <span className="sr-only">Loading page content…</span>
  </main>
 );
}

export function AnalyticsRouteSkeleton() {
 return <RouteSkeleton variant="analytics"/>;
}
