import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!UUID.test(id))return NextResponse.json({error:"Invalid export."},{status:400});
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const {data:job,error}=await s.from("exports").select("id,status,storage_path,format,expires_at").eq("id",id).eq("requested_by",user.id).maybeSingle();
 if(error||!job)return NextResponse.json({error:"Export not found."},{status:404});
 if(!job.expires_at||!Number.isFinite(Date.parse(job.expires_at))||Date.parse(job.expires_at)<=Date.now())return NextResponse.json({error:"This export has expired. Create a new export."},{status:410});
 if(job.status!=="completed"||!job.storage_path)return NextResponse.json({error:"Export is not ready yet."},{status:409});
 // Storage cleanup policies also grant scoped object reads. Require the dedicated download gate
 // explicitly, so cleanup access cannot produce a user-facing signed download.
 const {data:allowed,error:authorizationError}=await s.rpc("can_download_transaction_export",{p_path:job.storage_path});
 if(authorizationError)return NextResponse.json({error:"Export download access could not be checked."},{status:503,headers:{"Cache-Control":"private, no-store"}});
 if(allowed!==true)return NextResponse.json({error:"Export download access is no longer available."},{status:403,headers:{"Cache-Control":"private, no-store"}});
 const {data:signed,error:signedError}=await s.storage.from("bankverto-exports").createSignedUrl(job.storage_path,60,{download:job.format==='tally_xml'?'bankverto-tally-vouchers.xml':job.format==='tally_xlsx'?'bankverto-tally-vouchers.xlsx':`bankverto-export.${job.format}`});
 if(signedError||!signed?.signedUrl)return NextResponse.json({error:"Export download could not be prepared."},{status:503});
 return NextResponse.redirect(signed.signedUrl,{status:302,headers:{'Cache-Control':'private, no-store'}});
}

