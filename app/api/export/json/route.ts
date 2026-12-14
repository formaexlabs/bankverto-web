import {NextResponse} from 'next/server';
import {exportData} from '@/lib/exports/request';
import {serializeJsonExport} from '@/lib/exports/serialize';
export async function GET(request:Request) {
  const result=await exportData(request,'json_export',new URL(request.url).searchParams.get('workspace')==='ca');
  if ('error' in result) return NextResponse.json({error:result.error},{status:result.status});
  return new NextResponse(serializeJsonExport(result.workspaceId,result.headers,result.rows),{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="bankverto-transactions.json"','Cache-Control':'private, no-store'}});
}
