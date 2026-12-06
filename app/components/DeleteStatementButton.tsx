'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import ConfirmAction from './ConfirmAction';

export default function DeleteStatementButton({documentId,filename,workspaceId,redirectTo,onDeleted,buttonClassName}:{documentId:string;filename:string;workspaceId?:string;redirectTo?:string;onDeleted?:()=>void|Promise<void>;buttonClassName?:string}){
 const router=useRouter();
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function remove(){
  if(busy)return;
  setBusy(true);setError('');
  try{
   const response=await fetch('/api/documents/'+encodeURIComponent(documentId)+(workspaceId?'?workspaceId='+encodeURIComponent(workspaceId):''),{method:'DELETE'});
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(result.error||'Could not delete this statement. Please try again.');
   if(onDeleted)await onDeleted();else if(redirectTo)router.replace(redirectTo);else router.refresh();
   return true;
  }catch(e){setError(e instanceof Error?e.message:'Could not connect. Please try again.');return false}
  finally{setBusy(false)}
 }
 return <div className="row-actions"><ConfirmAction label="Delete" title={'Delete '+filename+'?'} description={"The source file and its processed transactions will be permanently removed."+(workspaceId?" All clients sharing this statement will lose access.":"")+" Monthly quota already consumed is not restored."} confirmLabel="Delete statement" className={buttonClassName} busy={busy} error={error} onConfirm={remove}/></div>;
}
