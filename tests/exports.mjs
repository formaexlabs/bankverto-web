import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {exportHeaders,normalizeChronologicalSnapshot,resolveExportDateBasis,transactionExportRow,csvCell} from '../lib/exports/rows.ts';
import {transactionWorkbook,workbookCell,exportSummary} from '../lib/exports/workbook.ts';
import {formatDecimal,formatTransactionDecimal,formatCurrencyDecimal,formatIndianDecimal} from '../lib/decimal-format.ts';
const values=['9007199254740.11','=HYPERLINK("https://example.invalid","test")','+SUM(1,2)','-SUM(1,2)','@SUM(1,2)','\tTAB','\rCR','<Merchant & Sons>','Crédit café','-123.4500'];
// XML parsers normalize \r to \n per XML 1.0 end-of-line handling.
const expectedSanitized=['9007199254740.11','\'=HYPERLINK("https://example.invalid","test")','\'+SUM(1,2)','\'-SUM(1,2)','\'@SUM(1,2)','\'\tTAB','\'\nCR','<Merchant & Sons>','Crédit café','-123.4500'];
const buffer=await transactionWorkbook(['Exact values'],values.map(value=>[value]));
const verified=spawnSync('python3',['-c',`
import io,json,sys,zipfile,xml.etree.ElementTree as ET
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
root=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
assert not root.findall('.//s:f',ns), 'untrusted content became a formula'
strings=[]
if 'xl/sharedStrings.xml' in z.namelist():
 for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('s:si',ns):
  strings.append(''.join(si.itertext()))
values=[]
for c in root.findall('.//s:c',ns):
 if c.get('t')=='s': values.append(strings[int(c.find('s:v',ns).text)])
 elif c.get('t')=='inlineStr': values.append(''.join(c.find('s:is',ns).itertext()))
 else: raise AssertionError('expected explicit string cell')
print(json.dumps(values))
`],{input:buffer,encoding:'utf8'});
assert.equal(verified.status,0,verified.stderr);
assert.deepEqual(JSON.parse(verified.stdout),['Exact values',...expectedSanitized]);
assert.equal(csvCell('=SUM(1,2)'),'"\'=SUM(1,2)"');
assert.equal(csvCell('+1+2'),'"\'+1+2"');
assert.equal(csvCell('-SUM(1,2)'),'"\'-SUM(1,2)"');
assert.equal(csvCell('@cmd'),'"\'@cmd"');
assert.equal(csvCell('\tindented'),'"\'\tindented"');
assert.equal(csvCell('\rcarriage'),'"\'\rcarriage"');
assert.equal(csvCell('-123.4500'),'"-123.4500"');
assert.equal(formatDecimal('9007199254740.11'),'9,007,199,254,740.11');
assert.equal(formatDecimal('-123.4500'),'-123.4500');
assert.equal(formatTransactionDecimal('510.0000'),formatTransactionDecimal(510));
assert.equal(formatTransactionDecimal('510.0000'),'510.00');
assert.equal(formatTransactionDecimal('-123.4500'),'-123.45');
assert.equal(formatTransactionDecimal('9007199254740.1101'),'9,007,199,254,740.1101');
assert.equal(formatTransactionDecimal('0.00001'),'0.00001');
console.log('PASS Excel archive preserves exact decimals, Unicode and literal formula-like text');

assert.equal(formatCurrencyDecimal('1234567.8901','INR'),'INR 12,34,567.8901');
assert.equal(formatTransactionDecimal('-1234567.8900','INR'),'-12,34,567.89');
assert.equal(formatIndianDecimal('9007199254740993.1101'),'9,00,71,99,25,47,40,993.1101');
assert.equal(formatTransactionDecimal('0.00001','INR'),'0.00001');
assert.equal(formatCurrencyDecimal('1234567.8901','USD'),'USD 1,234,567.8901');
console.log('PASS Indian currency grouping preserves exact large values, signs and fractional precision');

assert.deepEqual(exportHeaders,[
  'Statement row','Transaction date','Transaction meaning',
  'Category','Payment rail','Debit (Dr)','Credit (Cr)',
  'Running balance','Reference / UTR','Original bank narration',
]);
assert.deepEqual(
  transactionExportRow({statement_sequence:3,transaction_date:'2026-10-24',transaction_time:'09:15:00',transaction_label:'Payment sent',merchant_raw:'ORIGINAL BANK TEXT',amount:'9007199254740.11',direction:'debit',balance:'1000.00',transaction_type:'transfer',currency:'USD',confidence:0.99}),
  [3,'2026-10-24','Payment sent','transfer','','9007199254740.11','','1000.00','','ORIGINAL BANK TEXT']
);
assert.equal(transactionExportRow({}).length,10);
console.log('PASS transaction exports contain the ten ledger-ready columns in order');

assert.deepEqual(
  transactionExportRow({statement_sequence:1,transaction_date:'2026-11-01',transaction_label:'UPI payment sent',manual_description:'Monthly groceries',merchant_raw:'BANK RAW',amount:'10.01',direction:'debit',transaction_type:'transfer'}),
  [1,'2026-11-01','Monthly groceries','transfer','','10.01','','','','BANK RAW']
);
assert.equal(
  transactionExportRow({statement_sequence:2,transaction_date:'2026-11-02',merchant_raw:'SUPERMARKET',amount:'250.00',direction:'debit',category_name:'Groceries',transaction_type:'expense'})[3],
  'Groceries',
);
assert.equal(
  transactionExportRow({statement_sequence:3,transaction_date:'2026-11-02',merchant_raw:'SUPERMARKET',amount:'250.00',direction:'debit',category_name:'  ',transaction_type:'transfer'})[3],
  'transfer',
);
assert.equal(
  transactionExportRow({statement_sequence:4,transaction_date:'2026-11-02',merchant_raw:'UNKNOWN ROW',amount:'10.00',direction:'debit',category_name:null,transaction_type:null})[3],
  'Uncategorized',
);

assert.equal(transactionExportRow({description:'Historical extracted text',merchant_raw:'Original',transaction_label:'Payment'})[2],'Payment');
{
  const r=transactionExportRow({statement_sequence:3,transaction_date:'2026-10-24',merchant_raw:'EMI DEBIT 154716943',amount:'4520.00',direction:'debit',payment_rail:'other',running_balance:'310676.06'});
  assert.equal(r[4],'Other');assert.equal(r[7],'310676.06');assert.equal(r[8],'154716943');
  assert.equal(transactionExportRow({merchant_raw:'x',bank_reference:'570189596135',payment_rail:'upi'})[8],'570189596135');
}

assert.equal(workbookCell('Amount','1250.5000').value,1250.5);
assert.equal(workbookCell('Debit (Dr)','1250.5000').value,1250.5);
assert.equal(workbookCell('Credit (Cr)','250.00').value,250);
assert.equal(workbookCell('Running balance','9850.25').value,9850.25);
assert.equal(workbookCell('Amount','9007199254740993.1101').type,String);
assert.equal(workbookCell('Original bank narration','=SUM(1,2)').type,String);
assert.equal(workbookCell('Original bank narration','=SUM(1,2)').value,"'=SUM(1,2)");
assert.equal(workbookCell('Original bank narration','\rCR').value,"'\rCR");
assert.equal(workbookCell('Statement row','8').value,8);
console.log('PASS numeric Excel amount/row cells and exact over-precision fallback');

const summary=exportSummary([
 {currency:'INR',direction:'credit',amount:'1325.0123'},
 {currency:'INR',direction:'debit',amount:'100.0101'},
 {currency:'INR',direction:null,amount:'2'},
 {currency:'INR',direction:'debit',amount:null},
 {currency:'USD',direction:'debit',amount:'10.02'},
]);
assert.deepEqual(summary.rows,[['INR',4,'1325.0123','100.0101','1225.0022',1,1],['USD',1,'0.0000','10.0200','-10.0200',0,0]]);
const summaryBook=await transactionWorkbook(['Amount'],[['1325.0123']],[summary]);
const checked=spawnSync('python3',['-c',`
import io,sys,zipfile,xml.etree.ElementTree as ET
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
book=ET.fromstring(z.read('xl/workbook.xml'))
assert [s.attrib['name'] for s in book.findall('.//s:sheet',ns)]==['Transactions','Summary']
root=ET.fromstring(z.read('xl/worksheets/sheet2.xml'))
assert root.find(".//s:c[@r='C2']/s:v",ns).text=='1325.0123'
assert root.find(".//s:c[@r='E3']/s:v",ns).text=='-10.02'
`],{input:summaryBook});
assert.equal(checked.status,0,String(checked.stderr));
console.log('PASS real XLSX summary sheet, numeric cells, exact currency-separated reporting and unresolved counts');

assert.equal(csvCell('4123456789012'),'"=""4123456789012"""');
assert.equal(csvCell('0012345678901'),'"=""0012345678901"""');
assert.equal(csvCell('₹1,250.00'),'"₹1,250.00"');
assert.equal(workbookCell('Reference / UTR','4123456789012').type,String);
assert.equal(workbookCell('Reference / UTR','4123456789012').value,'4123456789012');
assert.equal(resolveExportDateBasis('value'),'value');
assert.equal(resolveExportDateBasis('other'),'posting');

const newestFirst=[
  {id:'r3',transaction_date:'2026-04-02',value_date:'2026-04-03',statement_sequence:2,direction:'debit',amount:'250.00',merchant_raw:'Coffee'},
  {id:'r2',transaction_date:'2026-04-02',value_date:'2026-04-02',statement_sequence:1,direction:'credit',amount:'500.00',merchant_raw:'Refund'},
  {id:'r1',transaction_date:'2026-04-01',value_date:'2026-03-31',statement_sequence:1,direction:'credit',amount:'1000.00',running_balance:'1000.00',merchant_raw:'Opening'},
];
const chronoPosting=normalizeChronologicalSnapshot(newestFirst,{dateBasis:'posting'});
assert.deepEqual(chronoPosting.map(r=>r.id),['r1','r2','r3']);
assert.deepEqual(chronoPosting.map(r=>r.running_balance),['1000.00','1500.00','1250.00']);
const chronoValue=normalizeChronologicalSnapshot(newestFirst,{dateBasis:'value'});
assert.deepEqual(chronoValue.map(r=>r.id),['r1','r2','r3']);
assert.equal(transactionExportRow(chronoValue[0],'personal',{dateBasis:'value'})[1],'2026-03-31');
assert.equal(transactionExportRow(chronoValue[2],'personal',{dateBasis:'value'})[1],'2026-04-03');
console.log('PASS Excel-safe 11+ digit UTR/ID cells, chronological normalization, running balance and value_date toggle');
