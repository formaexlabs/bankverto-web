'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import ConfirmAction from './ConfirmAction';

export default function DeleteStatementButton({documentId,filename,onDeleted}:{documentId:string;filename:string;onDeleted?:()=>void|Promise<void>}){
 const router=useRouter();
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function remove(){
  if(busy)return;
  setBusy(true);setError('');
  try{
   const response=await fetch('/api/documents/'+encodeURIComponent(documentId),{method:'DELETE'});
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(result.error||'Could not delete this statement. Please try again.');
   if(onDeleted)await onDeleted();else router.refresh();
  }catch(e){setError(e instanceof Error?e.message:'Could not connect. Please try again.')}
  finally{setBusy(false)}
 }
 return <div className="row-actions"><ConfirmAction label="Delete" title={'Delete '+filename+'?'} description="The source file and its processed transactions will be permanently removed. Monthly quota already consumed is not restored." confirmLabel="Delete statement" busy={busy} onConfirm={remove}/>{error&&<p role="alert" className="status warn">{error}</p>}</div>;
}
