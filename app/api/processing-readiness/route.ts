import {NextResponse} from 'next/server';
import {processingReadiness} from '@/lib/processing-readiness';
export async function GET(){
 return NextResponse.json(await processingReadiness(),{headers:{'Cache-Control':'no-store'}});
}
