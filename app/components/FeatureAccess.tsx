import Link from '../ca/CAWorkspaceLink';

export default function FeatureAccess({feature,plan,description,planRequired=true}:{feature:string;plan:string;description:string;planRequired?:boolean}){
 return <section className="feature-access" aria-labelledby="feature-access-title">
  <div className="feature-access-icon" aria-hidden="true">↗</div>
  <h2 id="feature-access-title">{planRequired?`${feature} is included in ${plan}`:'Practice manager access required'}</h2>
  <p className="muted">{planRequired?description:'Ask your practice owner or administrator for access to this tool.'}</p>
  {planRequired&&<p className="feature-access-note">Upgrades apply to this practice. Your Personal plan is separate.</p>}
  <div className="feature-access-actions">{planRequired&&<Link className="btn primary" href="/ca/billing/upgrade">Upgrade practice</Link>}<Link className="btn quiet" href="/ca/documents">Back to documents</Link></div>
 </section>;
}
