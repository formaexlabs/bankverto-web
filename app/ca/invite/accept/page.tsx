import {redirect} from 'next/navigation';
export default async function RemovedFeature({searchParams}:{searchParams:Promise<{workspaceId?:string}>}){
 const {workspaceId}=await searchParams;
 redirect(workspaceId?'/ca/documents?'+new URLSearchParams({workspaceId}):'/workspaces');
}
