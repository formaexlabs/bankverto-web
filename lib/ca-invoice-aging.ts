/** In-app CA invoice aging. Never infer an actual customer debt from a bank line.
 * Only an entered due date and explicit existing match determine follow-up status.
 */
export type InvoiceAgingStatus='matched'|'overdue'|'due_soon'|'unmatched';
export function invoiceAgingStatus(invoice:{id:string;due_date:string|null},
 matchedInvoiceIds:ReadonlySet<string>,todayISO:string):InvoiceAgingStatus{
 if(matchedInvoiceIds.has(invoice.id))return 'matched';
 if(!invoice.due_date)return 'unmatched';
 const due=invoice.due_date;
 if(due<todayISO)return 'overdue';
 const current=new Date(todayISO+'T00:00:00.000Z');
 if(Number.isNaN(current.getTime()))return 'unmatched';
 const sevenDays=new Date(current.getTime()+7*86400000).toISOString().slice(0,10);
 if(due<=sevenDays)return 'due_soon';
 return 'unmatched';
}
export function localCalendarDay(now:Date):string{
 return now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
}
