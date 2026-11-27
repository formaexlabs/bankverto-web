import Link from '../(app)/ca/CAWorkspaceLink';
import AccessPanel from './AccessPanel';

const titles:Record<string,string>={'Custom rules':'Reuse corrections across statements','Ledger mapping':'Prepare your accounting export','Practice reports':'Track work across your practice'};

export default function FeatureAccess({feature,plan,description,planRequired=true}:{feature:string;plan:string;description:string;planRequired?:boolean}){
 return <AccessPanel title={planRequired?titles[feature]||feature:'Practice manager access required'} description={planRequired?description:'Ask your practice owner or administrator for access to this tool.'} plan={planRequired?plan:undefined}
  action={planRequired?<Link className="btn" href="/ca/settings?tab=billing">Plan &amp; usage</Link>:undefined}
  secondary={<Link className="access-secondary" href="/ca/documents">Back to documents</Link>}
  note={planRequired?'Availability depends on the plan and permissions for this practice.':undefined}/>;
}
