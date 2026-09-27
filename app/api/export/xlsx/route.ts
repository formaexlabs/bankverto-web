import {NextResponse} from 'next/server';
import * as XLSX from 'xlsx';
import {exportData,exportHeaders} from '@/lib/exports';
export async function GET(request:Request) {
  const result=await exportData(request,'xlsx_export',new URL(request.url).searchParams.get('workspace')==='ca');
  if ('error' in result) return NextResponse.json({error:result.error},{status:result.status});
  const sheet=XLSX.utils.aoa_to_sheet([exportHeaders,...result.rows]);
  sheet['!autofilter']={ref:sheet['!ref']??'A1:W1'};
  const book=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book,sheet,'Transactions');
  return new NextResponse(XLSX.write(book,{bookType:'xlsx',type:'buffer'}),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="bankverto-transactions.xlsx"','Cache-Control':'private, no-store'}});
}
