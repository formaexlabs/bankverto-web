import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'bankverto-review-'));
try{
 for(const name of ['india','decimal-format','transaction-filters','accounting','fy-statement-coverage','debt-planning']){
  const source=await fs.readFile('lib/'+name+'.ts','utf8');
  const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/from '(\.\/[^']+)'/g,"from '$1.mjs'");
  await fs.writeFile(path.join(temp,name+'.mjs'),code);
 }
 const load=name=>import(pathToFileURL(path.join(temp,name+'.mjs')));
 const {prepareVouchers,tallyXml}=await load('accounting');
 const {coverageReport,financialYearStart}=await load('fy-statement-coverage');
 const {debtProjection}=await load('debt-planning');
 const row={id:'a',transaction_date:'2026-04-01',amount:'9007199254740993.12',direction:'debit',currency:'INR',ledger_account:'Meals & Travel',merchant_raw:'UPI <merchant> “मित्र”',review_required:false,category_review_required:false,merchant_name_incomplete:false};
 const {vouchers,issues}=prepareVouchers([row],'Bank');
 assert.equal(issues.length,0);assert.equal(vouchers[0].entries[0].amount,'-9007199254740993.12');
 const xml=tallyXml(vouchers,'Company & Sons');
 assert.match(xml,/<SVCURRENTCOMPANY>Company &amp; Sons<\/SVCURRENTCOMPANY>/);assert.match(xml,/Meals &amp; Travel/);assert.match(xml,/UPI &lt;merchant&gt;/);assert.match(xml,/मित्र/);
 assert.equal(prepareVouchers([{...row,review_required:undefined}],'Bank').issues.length,1);
 assert.equal(prepareVouchers([{...row,transaction_date:'2026-02-31'}],'Bank').issues.length,1);
 assert.equal(prepareVouchers([{...row,currency:'USD'}],'Bank').issues.length,1);
 assert.equal(prepareVouchers([{...row,splits:[{label:'One',amount:'1',ledger_account:'One'},{label:'Two',amount:'2',ledger_account:'Two'}]}],'Bank').issues.length,1);
 assert.equal(prepareVouchers([{...row,amount:'100',direction:'credit',splits:[{label:'One',amount:'40.25',ledger_account:'One'},{label:'Two',amount:'59.75',ledger_account:'Two'}]}],'Bank').vouchers[0].entries.at(-1).amount,'-100');
 assert.equal(prepareVouchers([{...row,ledger_account:'Bank'}],'Bank').issues.length,1);
 assert.throws(()=>tallyXml(vouchers,'Bad\u0000company'));
 const doc={id:'a',filename:'a',accountKey:'acct',currency:'INR',sha256:'hash',start:'2025-04-01',end:'2025-04-30',labelled:true,opening:'0',closing:'9007199254740993.12',balanceVerified:true};
 let report=coverageReport([doc,{...doc,id:'b',sha256:'hash',start:'2025-05-01',end:'2025-05-31',opening:'9007199254740993.1200'}],2025);
 assert.equal(report.accounts[0].missingMonths.length,10);assert.equal(report.bridges[0].matches,true);assert.equal(report.duplicates.length,1);
 report=coverageReport([{...doc,end:'2026-03-31'},{...doc,id:'b',start:'2025-05-01',end:'2025-05-31'},{...doc,id:'c',start:'2025-06-01',end:'2025-06-30'}],2025);
 assert.equal(report.accounts[0].missingMonths.length,0);assert.equal(report.overlaps.length,2);
 assert.equal(coverageReport([{...doc,labelled:false}],2025).accounts.length,0);
 assert.equal(coverageReport([doc,{...doc,id:'usd',currency:'USD'}],2025).accounts.length,2);
 assert.equal(financialYearStart(new Date('2026-03-31T18:29:59Z')),2025);
 assert.equal(financialYearStart(new Date('2026-04-01T00:00:00Z')),2026);
 assert.deepEqual(debtProjection('1000','0','250'),{months:4,interest:'0.00',reason:null});
 assert.equal(debtProjection('1000','12','10').months,null);
 assert.equal(debtProjection('1000','12','100').months,11);
 assert.throws(()=>debtProjection('1000','101','100'));

 const sourceReview=await fs.readFile('app/components/SourceReview.tsx','utf8');
 const sourceCropRoute=await fs.readFile('app/api/documents/[id]/source-crop/route.ts','utf8');
 const caReviewRoute=await fs.readFile('app/api/ca/review/route.ts','utf8');
 const statementDetail=await fs.readFile('app/(app)/statements/[id]/StatementDetail.tsx','utf8');
 assert.match(sourceReview,/Exact extracted row/,'source review must surface precise row crops when coordinates exist');
 assert.match(sourceReview,/Financial evidence[\s\S]*Narration evidence/,'source review must separate financial and narration confidence');
 assert.match(sourceReview,/Fields to verify/,'source review must expose field-level review reasons');
 assert.match(sourceReview,/Open full source page/,'precise crops must retain a full-page fallback');
 assert.match(sourceCropRoute,/auth\.getUser\(\)[\s\S]*transactions[\s\S]*document_id/,'source crop bridge must authorize both document and transaction through user RLS');
 assert.match(sourceCropRoute,/storage.from\('bank-statements'\).download\(document.storage_path\)[\s\S]*renderStructuredStatementCrop/,'source crop uses the RLS-authorized original and stored coordinates');
 assert.doesNotMatch(sourceCropRoute,/source_bbox[\s\S]*JSON\.stringify\(\{[^}]*source_bbox/,'browser route must not forward client-controlled crop coordinates');
 assert.match(caReviewRoute,/source_bbox,extraction_evidence,financial_confidence,narration_confidence,review_fields/,'CA review API must load extraction evidence fields');
 assert.match(statementDetail,/source_bbox,extraction_evidence,financial_confidence,narration_confidence,review_fields/,'statement detail must load extraction evidence fields');

 const formatBridge=await fs.readFile('lib/format-coverage-bridge.ts','utf8');
 const coveragePage=await fs.readFile('app/(app)/admin/coverage/page.tsx','utf8');
 assert.match(formatBridge,/import 'server-only'/,'format coverage bridge must be server-only');
 assert.match(formatBridge,/createServiceAdmin[\s\S]*statement_format_coverage[\s\S]*statement_format_observations/,'coverage reads authorized structural telemetry in the server');
 assert.doesNotMatch(formatBridge,/\/v1\/internal\/format-coverage/,'coverage operates without the legacy service');
 assert.doesNotMatch(formatBridge,/NEXT_PUBLIC_/,'coverage bridge must not expose its credential through a public env variable');
 assert.match(coveragePage,/supabase\.rpc\('is_admin'\)/,'coverage dashboard must consult the sole-owner RPC');
 assert.match(coveragePage,/adminError\|\|adminAllowed!==true/,'coverage dashboard must deny access unless the sole-owner RPC is true');
 assert.match(coveragePage,/does not contain document IDs, workspace IDs, account IDs, narration, bank references, or financial values/,'coverage dashboard must surface its privacy boundary');
 assert.match(coveragePage,/Format matrix[\s\S]*Financial evidence/,'coverage dashboard must expose format-level financial quality');
 console.log('Accounting, completeness, debt planning, source review and coverage: 39 checks passed');
}finally{await fs.rm(temp,{recursive:true,force:true});}
