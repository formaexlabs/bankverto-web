import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

export async function POST(req:Request){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});
 const form=await req.formData();
 const file=form.get('file');
 if(!(file instanceof File))return NextResponse.json({error:'File required'},{status:400});
 if(file.size>25*1024*1024)return NextResponse.json({error:'Maximum file size is 25MB'},{status:413});
 const {data:workspace}=await supabase.from('workspaces').select('id').eq('owner_id',user.id).eq('workspace_type','personal').order('created_at',{ascending:true}).limit(1).maybeSingle();
 if(!workspace)return NextResponse.json({error:'Workspace not found'},{status:404});
 const {data:canUpload,error:quotaError}=await supabase.rpc('can_upload');
 if(quotaError)return NextResponse.json({error:'Upload quota check failed'},{status:500});
 if(!canUpload)return NextResponse.json({error:'Monthly upload limit reached. You can upload again next calendar month.'},{status:429});
 const id=crypto.randomUUID();
 const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
 const path=workspace.id+'/'+id+'/'+safe;
 const ins=await supabase.from('documents').insert({id,workspace_id:workspace.id,uploaded_by:user.id,storage_path:path,original_filename:file.name,mime_type:file.type||'application/octet-stream',byte_size:file.size,status:'uploaded'});
 if(ins.error){
   if(String(ins.error.message||'').includes('monthly_upload_limit_reached'))return NextResponse.json({error:'Monthly upload limit reached. You can upload again next calendar month.'},{status:429});
   return NextResponse.json({error:'Could not create document record'},{status:400});
 }
 const up=await supabase.storage.from('bank-statements').upload(path,file,{upsert:false,contentType:file.type||'application/octet-stream'});
 if(up.error){await supabase.from('documents').delete().eq('id',id);return NextResponse.json({error:'Could not store uploaded file'},{status:400});}
 const job=await supabase.from('processing_jobs').insert({document_id:id,workspace_id:workspace.id,status:'queued',idempotency_key:id}).select('id').single();
 if(job.error){await supabase.storage.from('bank-statements').remove([path]);await supabase.from('documents').delete().eq('id',id);return NextResponse.json({error:'Could not create processing job'},{status:400});}
 const queued=await supabase.from('documents').update({status:'queued'}).eq('id',id);
 if(queued.error){await supabase.storage.from('bank-statements').remove([path]);await supabase.from('documents').delete().eq('id',id);return NextResponse.json({error:'Could not queue document'},{status:500});}
 return NextResponse.json({documentId:id,jobId:job.data.id});
}
