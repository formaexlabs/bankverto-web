const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const vm=require('node:vm');
const source=fs.readFileSync('lib/upload-source.ts','utf8');
const moduleValue={exports:{}};
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
vm.runInNewContext(code,{exports:moduleValue.exports,require:()=>({}),process:{env:{}}});
const {uploadMime}=moduleValue.exports;
for(const [extension,mime] of Object.entries({ofx:'application/x-ofx',qfx:'application/x-qfx',xml:'application/xml',mt940:'application/x-mt940',sta:'application/x-mt940',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xls:'application/vnd.ms-excel'})){
 assert.equal(uploadMime('bank.'+extension.toUpperCase()),mime);
}
for(const name of ['bank.xlsm','bank.xlsb','bank.xml.exe','bank.qif','bank']) assert.equal(uploadMime(name),null);
assert.equal(uploadMime('bank.PDF'),'application/pdf');
assert.match(fs.readFileSync('app/api/upload/route.ts','utf8'),/uploadMime\(body.filename\) !== body.mimeType/);
const upload=fs.readFileSync('app/(app)/upload/UploadClient.tsx','utf8');
assert.match(upload,/\.ofx,\.qfx,\.xml,\.mt940,\.sta,\.xlsx,\.xls/);
assert.match(upload,/camt\.053 XML/);
console.log('Native statement upload MIME/API/browser boundary passed');
