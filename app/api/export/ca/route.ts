import {NextResponse} from 'next/server';
import {exportData} from '@/lib/exports/request';
import {csvCell} from '@/lib/exports/rows';
export async function GET(request:Request) {
  const result=await exportData(request,'csv_export',true);
  if ('error' in result) return NextResponse.json({error:result.error},{status:result.status});
  const lines=[result.headers,...result.rows];
  return new NextResponse('\ufeff'+lines.map(row=>row.map(csvCell).join(',')).join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="bankverto-ca-ledger.csv"','Cache-Control':'private, no-store'}});
}
