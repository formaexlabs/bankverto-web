import Link from '../ca/CAWorkspaceLink';
import AccessPanel from './AccessPanel';
import type {AccessItem} from './AccessPanel';

const titles:Record<string,string>={'Custom rules':'Reuse corrections across statements','Ledger mapping':'Prepare your accounting export','Practice reports':'Track work across your practice','Team management':'Set each member’s client access'};
const contents:Record<string,AccessItem[]>={
 'Custom rules':[{title:'Reuse corrections',description:'Save category and merchant rules for future statements.'},{title:'Keep the source',description:'Review corrections alongside the original transaction description.'}],
 'Ledger mapping':[{title:'Accounting ledgers',description:'Assign your ledger names to transaction categories.'},{title:'Export preparation',description:'Set tax codes and review mappings before export.'}],
 'Practice reports':[{title:'Statement activity',description:'Check document volumes and processing status.'},{title:'Review workload',description:'See reconciliation work and transactions awaiting a check.'}],
 'Team management':[{title:'Team access',description:'Manage the roles of existing practice members.'},{title:'Client assignments',description:'Choose which client records each member can access.'}],
};

export default function FeatureAccess({feature,plan,description,planRequired=true}:{feature:string;plan:string;description:string;planRequired?:boolean}){
 return <AccessPanel title={planRequired?titles[feature]||feature:'Practice manager access required'} description={planRequired?description:'Ask your practice owner or administrator for access to this tool.'} plan={planRequired?plan:undefined} items={planRequired?contents[feature]:undefined}
  action={planRequired?<Link className="btn primary" href="/ca/billing/upgrade">Upgrade practice</Link>:undefined}
  secondary={<Link className="access-secondary" href="/ca/documents">Back to documents</Link>}
  note={planRequired?'This upgrade applies to the selected practice. Your Personal plan is separate.':undefined}/>;
}
