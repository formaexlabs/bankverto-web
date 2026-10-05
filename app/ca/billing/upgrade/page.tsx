import WorkspaceUpgrade from '../../../components/WorkspaceUpgrade';
export const metadata={title:'Practice plans | Bankverto'};
export default async function PracticeUpgrade({searchParams}:{searchParams:Promise<{workspaceId?:string}>}){return <WorkspaceUpgrade family="ca" requestedWorkspace={(await searchParams).workspaceId}/>}
