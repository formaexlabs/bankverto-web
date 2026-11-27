import {transactionWorkbook} from './workbook';
import type {Voucher} from '../accounting';

export function tallyWorkbook(vouchers:Voucher[]){
  const headers=['Voucher Date','Voucher Type Name','Voucher Number','Ledger Name','Ledger Amount','Ledger Amount Dr/Cr','Narration','Instrument No','Instrument Date'];
  const rows=vouchers.flatMap(v=>v.entries.map((entry,index)=>[
    v.date,v.type,'bv-'+v.id,entry.ledger,entry.amount.replace(/^-/,''),
    entry.debit?'Dr':'Cr',index===0?v.narration:'',
    index===v.entries.length-1?v.bankReference??'':'',index===v.entries.length-1?v.date:'',
  ]));
  return transactionWorkbook(headers,rows);
}
