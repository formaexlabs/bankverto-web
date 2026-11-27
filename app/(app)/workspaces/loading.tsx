
import ActionIcon from '@/app/components/ActionIcon';
import Link from "next/link";
import Brand from "../../components/Brand";
import LoadingSignal from "../../components/LoadingSignal";

export default function Loading(){return <main className="workspace-picker workspace-picker-loading" aria-busy="true">
 <LoadingSignal/>
 <header><Brand/><Link href="/settings">Account settings <ActionIcon name="external"/></Link></header>
 <div className="workspace-picker-heading"><h1>Where are you working today?</h1><p role="status">Loading your workspaces…</p></div>
 <div className="workspace-picker-grid" aria-hidden="true"><div className="workspace-choice workspace-choice-skeleton"/><div className="workspace-choice workspace-choice-skeleton"/></div>
 </main>}
