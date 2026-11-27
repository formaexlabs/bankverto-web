import {transactionWorkbook} from './workbook';
import type {Voucher} from '../accounting';

export function tallyWorkbook(vouchers:Voucher[]){
  const headers=['Voucher Date','Voucher Type Name','Voucher Number','Ledger Name','Ledger Amount','Ledger Amount Dr/Cr','Narration','Instrument No','Instrument Date','Bill Reference','Bill Type','Bill Amount'];
  const rows=vouchers.flatMap(v=>v.entries.flatMap((entry,index)=>(entry.billAllocations?.length?entry.billAllocations:[{invoiceNumber:index===0?v.invoiceNumber??'':'',amount:entry.amount}]).map((bill,billIndex)=>[
    v.date,v.type,'bv-'+v.id,entry.ledger,bill.amount.replace(/^-/,''),
    entry.debit?'Dr':'Cr',index===0&&billIndex===0?v.narration:'',
    index===v.entries.length-1?v.bankReference??'':'',index===v.entries.length-1?v.date:'',bill.invoiceNumber,bill.invoiceNumber?'Agst Ref':'',bill.invoiceNumber?bill.amount.replace(/^-/, ''):'',
  ])));
  return transactionWorkbook(headers,rows);
}
