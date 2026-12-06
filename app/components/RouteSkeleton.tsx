import AppNav from "./AppNav";
import LoadingSignal from "./LoadingSignal";
type Variant="dashboard"|"table"|"analytics"|"statement"|"ca"|"generic";
export default function RouteSkeleton({variant="generic",withNav=false}:{variant?:Variant;withNav?:boolean}){
 return (
  <main className={`shell dashboard caldera-skeleton caldera-skeleton-${variant}`} role="status" aria-label="Loading page">
   <LoadingSignal/>
   {withNav&&<AppNav/>}
   <div className="caldera-skeleton-stack" aria-hidden="true">
    <div className="workspace-card caldera-skeleton-header">
     <span className="caldera-skeleton-chip"/>
     <div className="caldera-skeleton-title"/>
     <div className="caldera-skeleton-subtitle"/>
    </div>
    <div className="caldera-skeleton-kpis">
     <div className="workspace-card"><span className="caldera-skeleton-line short"/><div className="caldera-skeleton-metric"/></div>
     <div className="workspace-card"><span className="caldera-skeleton-line short"/><div className="caldera-skeleton-metric"/></div>
     <div className="workspace-card"><span className="caldera-skeleton-line short"/><div className="caldera-skeleton-metric"/></div>
    </div>
    <div className="workspace-card caldera-skeleton-panel">
     <span className="caldera-skeleton-line"/>
     <span className="caldera-skeleton-line"/>
     <span className="caldera-skeleton-line short"/>
    </div>
   </div>
   <span className="sr-only">Loading page content…</span>
  </main>
 );
}

export function AnalyticsRouteSkeleton() {
 return <RouteSkeleton variant="analytics"/>;
}
