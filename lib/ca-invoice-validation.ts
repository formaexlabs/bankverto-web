/** Manual CA invoice metadata, not invoice PDF OCR or tax validation. */
export const INVOICE_UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONEY=/^(?:0|[1-9][0-9]{0,14})(?:\.[0-9]{1,4})?$/;
const DATE=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
function validDate(value:unknown):value is string{
 if(typeof value!=='string'||!DATE.test(value))return false;
 const d=new Date(value+'T00:00:00.000Z');
 return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===value;
}
export type InvoiceCreate={
 clientId:string;invoiceNumber:string;counterparty:string;invoiceDate:string;
 dueDate:string|null;amount:string;currency:string;direction:'receivable'|'payable';
};
export function parseInvoiceCreate(value:unknown):InvoiceCreate|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 if(typeof v.clientId!=='string'||!INVOICE_UUID.test(v.clientId))return null;
 const number=typeof v.invoiceNumber==='string'?v.invoiceNumber.trim():'';
 const counterparty=typeof v.counterparty==='string'?v.counterparty.trim():'';
 if(!number||number.length>100||!counterparty||counterparty.length>180)return null;
 if(!validDate(v.invoiceDate))return null;
 const due=v.dueDate==null||v.dueDate===''?null:v.dueDate;
 if(due!==null&&(!validDate(due)||due<v.invoiceDate))return null;
 if(typeof v.amount!=='string'||!MONEY.test(v.amount)||!/[1-9]/.test(v.amount))return null;
 if(typeof v.currency!=='string'||!/^[A-Z]{3}$/.test(v.currency))return null;
 if(v.direction!=='receivable'&&v.direction!=='payable')return null;
 return {clientId:v.clientId,invoiceNumber:number,counterparty,
  invoiceDate:v.invoiceDate,dueDate:due,amount:v.amount,currency:v.currency,
  direction:v.direction};
}
