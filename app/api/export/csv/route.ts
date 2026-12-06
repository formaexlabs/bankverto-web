import {NextResponse} from 'next/server';
import {exportData} from '@/lib/exports/request';
import {csvCell} from '@/lib/exports/rows';
export async function GET(request:Request) {
  const result=await exportData(request,'csv_export',new URL(request.url).searchParams.get('workspace')==='ca');
  if ('error' in result) return NextResponse.json({error:result.error},{status:result.status});
  return new NextResponse('\ufeff'+[result.headers,...result.rows].map(row=>row.map(csvCell).join(',')).join('\r\n'),{
    headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="bankverto-transactions.csv"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
  });
}
