import test from 'node:test';import assert from 'node:assert/strict';
import ts from 'typescript';import fs from 'node:fs';
const js=ts.transpileModule(fs.readFileSync('lib/ca-fy-coverage.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const m=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
test('FY runs Apr to Mar and labels correctly',()=>{
  assert.equal(m.fyLabel(2026),'2026-27');
  assert.equal(m.fyStartYearFor(new Date('2027-02-10')),2026);
  const c=m.fyCoverage(2026,[]);assert.equal(c.length,12);assert.equal(c[0].label,'Apr');assert.equal(c[11].key,'2027-03');
});
test('covered, partial and missing months',()=>{
  const c=m.fyCoverage(2026,[{start:'2026-04-01',end:'2026-05-31'},{start:'2026-06-10',end:'2026-06-30'},{start:'2026-07-01',end:'2026-07-31'}]);
  assert.deepEqual(c.slice(0,5).map(x=>x.state),['covered','covered','partial','covered','missing']);
});
test('adjacent statements stitch a month together',()=>{
  const c=m.fyCoverage(2026,[{start:'2026-04-01',end:'2026-04-15'},{start:'2026-04-16',end:'2026-04-30'}]);
  assert.equal(c[0].state,'covered');
});
test('chase list stops at the current month and WhatsApp link encodes',()=>{
  const c=m.fyCoverage(2026,[]);const due=m.monthsToChase(c,new Date('2026-06-15'));
  assert.deepEqual(due.map(x=>x.label),['Apr','May','Jun']);
  const l=m.whatsappReminderLink('Asha',due,'+91 98765-43210');
  assert.ok(l.startsWith('https://wa.me/919876543210?text='));assert.ok(l.includes('Apr%202026'));
});
