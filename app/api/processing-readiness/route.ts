import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
export async function GET(){
 const client=await createClient();
 const {data,error}=await client.rpc('financial_ai_processing_ready');
 return NextResponse.json({ready:!error&&data===true},{headers:{'Cache-Control':'no-store'}});
}
