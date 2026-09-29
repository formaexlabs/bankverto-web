import {NextResponse} from 'next/server';
import {exportData,exportHeaders} from '@/lib/exports';
export async function GET(request:Request) {
  const result=await exportData(request,'json_export',new URL(request.url).searchParams.get('workspace')==='ca');
  if ('error' in result) return NextResponse.json({error:result.error},{status:result.status});
  return NextResponse.json({workspaceId:result.workspaceId,transactions:result.rows.map(row=>Object.fromEntries(result.headers.map((key,i)=>[key,row[i]??null])))},{headers:{'Content-Disposition':'attachment; filename="bankverto-transactions.json"','Cache-Control':'private, no-store'}});
}
