import {NextResponse} from 'next/server';
import {exportData} from '@/lib/exports/request';
import {transactionWorkbook,exportSummary} from '@/lib/exports/workbook';
export async function GET(request:Request) {
  const result=await exportData(request,'xlsx_export',new URL(request.url).searchParams.get('workspace')==='ca');
  if ('error' in result) return NextResponse.json({error:result.error},{status:result.status});
  try {
    const buffer=await transactionWorkbook(result.headers,result.rows,[exportSummary(result.snapshot)]);
    return new NextResponse(new Uint8Array(buffer),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="bankverto-transactions.xlsx"','Cache-Control':'private, no-store'}});
  } catch {
    return NextResponse.json({error:'The Excel file could not be created. Try a smaller date range.'},{status:503});
  }
}
