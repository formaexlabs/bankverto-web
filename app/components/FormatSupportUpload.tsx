'use client';
import Link from 'next/link';
import {useRef,useState} from 'react';
import {createClient} from '@/lib/supabase/browser';
import {sourceChecksum} from '@/lib/upload-source';
import {FORMAT_SUPPORT_BUCKET,FORMAT_SUPPORT_MAX_BYTES,FORMAT_SUPPORT_NOTICE,formatSupportMime} from '@/lib/format-support';

export default function FormatSupportUpload({documentId}:{documentId:string}){
 const [file,setFile]=useState<File|null>(null),[consented,setConsented]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[receipt,setReceipt]=useState(''),[withdrawn,setWithdrawn]=useState(false),[preparedUpload,setPreparedUpload]=useState(false);
 const requestId=useRef<string|null>(null);
 async function send(event:React.FormEvent){
  event.preventDefault();if(busy||!consented||!file)return;
  const mime=formatSupportMime(file.name);if(!mime||file.size<1||file.size>FORMAT_SUPPORT_MAX_BYTES){setError('Choose a supported statement file up to 25 MB.');return}
  setBusy(true);setError('');setPreparedUpload(true);
  const id=requestId.current||(requestId.current=crypto.randomUUID());
  try{
   const response=await fetch('/api/format-support',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),body:JSON.stringify({action:'prepare',id,documentId,filename:file.name,mimeType:mime,byteSize:file.size,sha256:await sourceChecksum(file),consented:true,noticeVersion:FORMAT_SUPPORT_NOTICE})});
   const prepared=await response.json();if(!response.ok)throw Error(prepared.error||'Support upload unavailable.');
   if(!prepared.uploaded){
    const transfer=await createClient().storage.from(FORMAT_SUPPORT_BUCKET).uploadToSignedUrl(prepared.path,prepared.token,file,{contentType:mime});
    if(transfer.error)throw Error('File transfer could not finish. Retry with the same file.');
    const finish=await fetch('/api/format-support',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),body:JSON.stringify({action:'finish',id})});
    const completed=await finish.json();if(!finish.ok)throw Error(completed.error||'Support receipt could not be confirmed.');setReceipt(completed.requestId);
   }else setReceipt(prepared.requestId);
  }catch(cause){setError(cause instanceof Error?cause.message:'Support upload unavailable.')}finally{setBusy(false)}
 }
 async function withdraw(){
  if(!requestId.current||busy)return;setBusy(true);setError('');
  try{const response=await fetch('/api/format-support',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'withdraw',id:requestId.current}),signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('Withdrawal could not be confirmed.');setWithdrawn(true);setReceipt('')}
  catch{setError('Withdrawal could not be confirmed. Try again.')}finally{setBusy(false)}
 }
 return <details className='card'><summary>Send this statement for format support</summary>
  <p>Share a separate copy with Bankverto support to investigate this failed format. Access expires after 14 days; scheduled cleanup then deletes the copy. This does not grant permission for training or a certification corpus.</p>
  {error&&<p className='status warn' role='alert'>{error}</p>}
  {withdrawn?<p role='status'>Support sharing withdrawn. The copy is queued for deletion.</p>:receipt?<p role='status'>Support request recorded: {receipt}. <button type='button' className='btn small' disabled={busy} onClick={()=>void withdraw()}>Withdraw copy sharing</button></p>:<form onSubmit={send}>
   <label>Statement copy<input type='file' accept='.pdf,.csv,.xls,.xlsx,.png,.jpg,.jpeg,.ofx,.qfx,.xml,.mt940,.sta' disabled={busy||preparedUpload} onChange={event=>{setFile(event.target.files?.[0]||null);setConsented(false);setError('')}}/></label>
   <label><input type='checkbox' checked={consented} disabled={busy} onChange={event=>setConsented(event.target.checked)}/>I am authorized to share this copy with Bankverto support for format troubleshooting under notice {FORMAT_SUPPORT_NOTICE}. It may contain financial and personal information.</label>
   <p><Link href='/privacy#format-support-notice'>Read the separate support-copy notice</Link></p>
   <p className='muted'>No file is transferred until you select consent and submit. Do not include passwords or unrelated documents.</p>
   <button className='btn' disabled={busy||!consented||!file}>{busy?'Sending copy…':'Upload consented copy'}</button>
   {preparedUpload&&<button type='button' className='btn small' disabled={busy} onClick={()=>void withdraw()}>Cancel support sharing</button>}
  </form>}
 </details>;
}
