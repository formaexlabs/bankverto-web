import Link from 'next/link';
import {Building2,ChevronDown,UserRound} from 'lucide-react';
import styles from './PublicWorkspacesMenu.module.css';

type WorkspaceHref='/personal-finance'|'/accountant-workspace';

export default function PublicWorkspacesMenu({activeHref,mobile=false}:{activeHref?:WorkspaceHref;mobile?:boolean}){
 return <details className={styles.menu+(mobile?' '+styles.mobile:'')} data-active={activeHref?'true':undefined}>
  <summary className={styles.trigger}>Workspaces <ChevronDown size={15} strokeWidth={1.8} aria-hidden="true"/></summary>
  <div className={styles.panel} aria-label="Choose a workspace">
   <Link href="/personal-finance" aria-current={activeHref==='/personal-finance'?'page':undefined} className={styles.choice}>
    <span className={styles.icon}><UserRound size={19} strokeWidth={1.65} aria-hidden="true"/></span>
    <span className={styles.copy}><strong>Personal Finance</strong><small>Expenses, budgets and subscriptions</small></span>
   </Link>
   <Link href="/accountant-workspace" aria-current={activeHref==='/accountant-workspace'?'page':undefined} className={styles.choice}>
    <span className={styles.icon}><Building2 size={19} strokeWidth={1.65} aria-hidden="true"/></span>
    <span className={styles.copy}><strong>CA Workspace</strong><small>Client statements and accounting</small></span>
   </Link>
  </div>
 </details>;
}
