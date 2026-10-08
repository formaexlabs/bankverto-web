import {redirect} from 'next/navigation';

/** Keep old bookmarks working without maintaining duplicate product pages. */
export default async function RetiredFeature({searchParams}:{searchParams:Promise<{workspaceId?:string}>}){
 const {workspaceId}=await searchParams;
 redirect(workspaceId?'/ca/documents?'+new URLSearchParams({workspaceId}):'/workspaces');
}
