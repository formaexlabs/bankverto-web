import assert from 'node:assert/strict';
import test from 'node:test';
import {zipSync,strToU8} from 'fflate';
import {Worker} from 'node:worker_threads';

const csv='Date,Description,Debit,Credit,Balance,Currency\n2026-11-20,Purchase,1.23,,98.77,INR\n2026-11-21,Payment,,10.00,108.77,INR\n';
const ofx='<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>USD</CURDEF><BANKACCTFROM><BANKID>0001</BANKID><ACCTID>001</ACCTID><ACCTTYPE>CHECKING</ACCTTYPE></BANKACCTFROM><BANKTRANLIST><DTSTART>20260101</DTSTART><DTEND>20260131</DTEND><STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20260103</DTPOSTED><TRNAMT>-3.25</TRNAMT><FITID>SYN001</FITID><NAME>Purchase</NAME></STMTTRN></BANKTRANLIST><LEDGERBAL><BALAMT>96.75</BALAMT><DTASOF>20260131</DTASOF></LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>';
const xml='<Document><BkToCstmrStmt><Stmt><Acct><Id><Othr><Id>fixture</Id></Othr></Id><Ccy>USD</Ccy></Acct><Ntry><Amt Ccy="USD">3.25</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2026-01-03</Dt></BookgDt><AddtlNtryInf>Purchase</AddtlNtryInf></Ntry></Stmt></BkToCstmrStmt></Document>';
const mt940=':20:FIXTURE\n:25:123456\n:28C:1\n:60F:C260101USD100,00\n:61:260103D3,25NTRFNOREf\n:86:Purchase\n:62F:C260131USD96,75\n';

const sheetRows=csv.trim().split('\n').map((line,i)=>{
  const row=i+1;
  const cells=line.split(',').map((value,j)=>'<c r="'+String.fromCharCode(65+j)+row+'" t="inlineStr"><is><t>'+value+'</t></is></c>').join('');
  return '<row r="'+row+'">'+cells+'</row>';
}).join('');
const xlsx=zipSync({
  'xl/workbook.xml':strToU8('<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet r:id="s1"/></sheets></workbook>'),
  'xl/_rels/workbook.xml.rels':strToU8('<Relationships><Relationship Id="s1" Type="types/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
  'xl/worksheets/sheet1.xml':strToU8('<worksheet><sheetData>'+sheetRows+'</sheetData></worksheet>'),
});

async function parse(bytes, filename, mime) {
  const thread=new Worker(new URL('../processing/native/parse.mjs',import.meta.url),{
    env:{},workerData:{bytes:Buffer.from(bytes),filename,mime,inputs:{}},
  });
  try {
    return await new Promise((resolve,reject)=>{
      thread.once('message',resolve);
      thread.once('error',reject);
      thread.once('exit',code=>reject(Error('Native worker exited without a result: '+code)));
    });
  } finally {await thread.terminate();}
}

test('runs the native parser without credentials and preserves exact ledger amounts',async()=>{
  const cases=[
    [csv,'bank.csv','text/csv','csv','1.23','INR'],
    [ofx,'bank.ofx','application/x-ofx','ofx','3.25','USD'],
    [ofx,'bank.qfx','application/x-qfx','ofx','3.25','USD'],
    [xml,'bank.xml','application/xml','camt053','3.25','USD'],
    [xlsx,'bank.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','xlsx','1.23','INR'],
    [mt940,'bank.sta','application/x-mt940','mt940','3.25','USD'],
  ];
  for(const [bytes,file,mime,kind,amount,currency] of cases){
    const got=await parse(bytes,file,mime);
    assert.equal(got.kind,kind,JSON.stringify(got.error));
    assert.equal(got.rows[0].amount,amount);
    assert.equal(got.rows[0].currency,currency);
    assert.equal(got.rows[0].direction,'debit');
    assert.equal(got.rows[0].processing_version,'bankverto-native-v1');
    if(kind==='ofx')assert.deepEqual(got.balances,{currency:'USD',opening_balance:null,closing_balance:'96.75'});
    if(kind==='mt940')assert.deepEqual(got.balances,{currency:'USD',opening_balance:'100.00',closing_balance:'96.75'});
  }
  const later=await parse(ofx.replace('<DTASOF>20260131','<DTASOF>20260201'),'later.ofx','application/x-ofx');
  assert.equal(later.balances.closing_balance,null);
  const camt=xml.replace('<Ntry>','<Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy="USD">100.00</Amt><CdtDbtInd>CRDT</CdtDbtInd></Bal><Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy="USD">96.75</Amt><CdtDbtInd>CRDT</CdtDbtInd></Bal><Ntry>');
  const camtResult=await parse(camt,'bank.xml','application/xml');
  assert.deepEqual(camtResult.balances,{currency:'USD',opening_balance:'100.00',closing_balance:'96.75'});
  const bad=await parse('<!DOCTYPE x [<!ENTITY xx SYSTEM "file:///bankverto/input">]>'+xml,'bad.xml','application/xml');
  assert.deepEqual(bad,{error:'native_statement_needs_review'});
});

test('native imports with valid rows and mathematically inconsistent optional balances still complete',async()=>{
  for(const [data,filename,mime,kind] of [
    [csv.replace('108.77','999.77'),'mismatch.csv','text/csv','csv'],
    [mt940.replace('96,75','999,75'),'mismatch.sta','application/x-mt940','mt940'],
    [xml.replace('<Ntry>','<Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy="USD">100.00</Amt><CdtDbtInd>CRDT</CdtDbtInd></Bal><Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy="USD">999.75</Amt><CdtDbtInd>CRDT</CdtDbtInd></Bal><Ntry>'),'mismatch.xml','application/xml','camt053'],
  ]){
    const got=await parse(data,filename,mime);
    assert.equal(got.kind,kind,JSON.stringify(got.error));
    assert.equal(got.rows.length,kind==='csv'?2:1);
    if(kind==='csv')assert.equal(got.rows[1].running_balance,'999.77');
    else assert.equal(got.balances.closing_balance,'999.75');
  }
});

test('unreadable optional CSV balance cannot reject posted rows',async()=>{
 const got=await parse(csv.replace('108.77','unknown'),'invalid-balance.csv','text/csv');
 assert.equal(got.kind,'csv',JSON.stringify(got.error));
 assert.deepEqual(got.rows.map(row=>[row.amount,row.running_balance]),[['1.23','98.77'],['10.00',null]]);
});


test('native monetary column interpretation is independent of balance-chain arithmetic',async()=>{
 const extra='Date,Description,Debit,Credit,Record Number,Currency\n2026-11-20,Purchase,1.23,,991,INR\n2026-11-21,Payment,,10.00,411,INR\n';
 const got=await parse(extra,'extra-numeric.csv','text/csv');
 assert.equal(got.kind,'csv',JSON.stringify(got.error));
 assert.deepEqual(got.rows.map(row=>[row.amount,row.direction]),[['1.23','debit'],['10.00','credit']]);
 const ambiguous='Date,Description,Field A,Field B,Currency\n2026-11-20,Purchase,-1.23,98.77,INR\n2026-11-21,Payment,10.00,108.77,INR\n2026-11-22,Purchase,-1.00,107.77,INR\n';
 for(const data of [ambiguous,ambiguous.replace('108.77','999.77')]){
   const unknown=await parse(data,'unlabeled.csv','text/csv');
   assert.deepEqual(unknown,{error:'native_transaction_requires_review'});
 }
});

test('generic table transport preserves raw records without interpreting financial columns',async()=>{
 async function raw(bytes,mime){
  const thread=new Worker(new URL('../processing/native/parse.mjs',import.meta.url),{
    env:{},workerData:{bytes:Buffer.from(bytes),filename:'synthetic',mime,inputs:{},rawGrid:true},
  });
  try{return await new Promise((resolve,reject)=>{thread.once('message',resolve);thread.once('error',reject);thread.once('exit',()=>reject(Error('worker exited')));});}
  finally{await thread.terminate()}
 }
 const unusual='Account extract\r\nWhen;Details;Movement;Available\r\n21/11/26;"Fee; note\r\ncontinuation";(2,13);999,99\r\n\r\n21/11/26;Other;3,00;?\r\n';
 const decoded=await raw(unusual,'text/csv');
 assert.equal(decoded.kind,'csv');
 assert.equal(decoded.records.join(''),unusual);
 assert.equal(decoded.records.length,5);
 assert.match(decoded.records[2],/\r\ncontinuation/);
 const workbook=await raw(xlsx,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
 assert.equal(workbook.kind,'xlsx');
 assert.deepEqual(workbook.records,csv.trim().split('\n').map(line=>line.split(',')));
 assert(!('rows' in workbook));
});
