const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const { strToU8, zipSync } = require('fflate');

function compile(file, overrides = {}) {
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = module.paths;
  const original = mod.require.bind(mod);
  mod.require = (name) => overrides[name] || original(name);
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText,
    file,
  );
  return mod.exports;
}

const {
  tryDecodeStatementGridTs,
  GridDecodeSecurityError,
} = compile('lib/processing/ts-grid-decode.ts');

const CSV_MIME = 'text/csv';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const XLS_MIME = 'application/vnd.ms-excel';

function buildXlsx({
  sheetXml,
  sharedStringsXml = null,
  stylesXml = null,
  workbookXml = null,
  relsXml = null,
  extraEntries = {},
}) {
  const wb = workbookXml || `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;
  const rels = relsXml || `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`;
  const entries = {
    'xl/workbook.xml': strToU8(wb),
    'xl/_rels/workbook.xml.rels': strToU8(rels),
    'xl/worksheets/sheet1.xml': strToU8(sheetXml),
    ...extraEntries,
  };
  if (sharedStringsXml) entries['xl/sharedStrings.xml'] = strToU8(sharedStringsXml);
  if (stylesXml) entries['xl/styles.xml'] = strToU8(stylesXml);
  return zipSync(entries, { level: 1 });
}

// 1. CSV: UTF-8 BOM, CRLF, quoted commas, escaped quotes, embedded newlines, blank lines
const csvComplex = Buffer.from(
  '\uFEFFDate,Description,Amount\r\n' +
    '2025-04-01,"UPI, ""Swiggy""\nFood order",450.25\r\n' +
    '\r\n' +
    '2025-04-02,"NEFT & CO",12500.00\n',
  'utf8',
);
const csvDecoded = tryDecodeStatementGridTs(csvComplex, CSV_MIME);
assert.equal(csvDecoded.status, 'decoded');
assert.equal(csvDecoded.grid.kind, 'csv');
assert.deepEqual(csvDecoded.grid.records, [
  'Date,Description,Amount\r\n',
  '2025-04-01,"UPI, ""Swiggy""\nFood order",450.25\r\n',
  '\r\n',
  '2025-04-02,"NEFT & CO",12500.00\n',
]);

// 2. CSV: semicolon and tab delimiters
const csvSemi = Buffer.from('Date;Narration;Amount\n2025-04-01;Rent;15000.00\n', 'utf8');
assert.equal(tryDecodeStatementGridTs(csvSemi, CSV_MIME).grid.records.length, 2);
const csvTab = Buffer.from('Date\tNarration\tAmount\n2025-04-01\tSalary\t50000.00\n', 'utf8');
assert.equal(tryDecodeStatementGridTs(csvTab, CSV_MIME).grid.records.length, 2);

// 3. XLSX: sharedStrings (plain + rich <r><t>), inlineStr, numeric & exponent, date style, d, str, sparse AA
const xlsxFixture = buildXlsx({
  sharedStringsXml: `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="3" uniqueCount="3">
  <si><t>Date</t></si>
  <si><r><t>ACME </t></r><r><t>&amp; Co &lt;Ltd&gt; &#65;</t></r></si>
  <si><t>Balance</t></si>
</sst>`,
  stylesXml: `<?xml version="1.0" encoding="UTF-8"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="dd-mmm-yyyy"/></numFmts>
  <cellXfs count="2">
    <xf numFmtId="0"/>
    <xf numFmtId="164"/>
  </cellXfs>
</styleSheet>`,
  sheetXml: `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="s"><v>0</v></c>
      <c r="B1" t="inlineStr"><is><t>Narration</t></is></c>
      <c r="C1" t="s"><v>2</v></c>
      <c r="AA1" t="str"><v>Ref</v></c>
    </row>
    <row r="2">
      <c r="A2" s="1"><v>45748</v></c>
      <c r="B2" t="s"><v>1</v></c>
      <c r="C2"><v>1.25E+3</v></c>
      <c r="AA2" t="d"><v>2025-04-01T10:20:30Z</v></c>
    </row>
    <row r="3"></row>
  </sheetData>
</worksheet>`,
});
const xlsxDecoded = tryDecodeStatementGridTs(xlsxFixture, XLSX_MIME);
assert.equal(xlsxDecoded.status, 'decoded');
assert.equal(xlsxDecoded.grid.kind, 'xlsx');
assert.equal(xlsxDecoded.grid.records.length, 2);
assert.equal(xlsxDecoded.grid.records[0][0], 'Date');
assert.equal(xlsxDecoded.grid.records[0][1], 'Narration');
assert.equal(xlsxDecoded.grid.records[0][2], 'Balance');
assert.equal(xlsxDecoded.grid.records[0][26], 'Ref');
assert.equal(xlsxDecoded.grid.records[1][0], '2025-04-01');
assert.equal(xlsxDecoded.grid.records[1][1], 'ACME & Co <Ltd> A');
assert.equal(xlsxDecoded.grid.records[1][2], '1250');
assert.equal(xlsxDecoded.grid.records[1][26], '2025-04-01');

// 4. Security hard-rejections (must throw GridDecodeSecurityError, NEVER fallback)
const xxeSheet = buildXlsx({
  sheetXml: `<!DOCTYPE foo [<!ENTITY xxe "bad">]><worksheet><sheetData/></worksheet>`,
});
assert.throws(
  () => tryDecodeStatementGridTs(xxeSheet, XLSX_MIME),
  (err) => err instanceof GridDecodeSecurityError && err.code === 'unsafe_statement_xml',
);

const vbaSheet = buildXlsx({
  sheetXml: `<worksheet><sheetData/></worksheet>`,
  extraEntries: { 'xl/vbaProject.bin': strToU8('macro') },
});
assert.throws(
  () => tryDecodeStatementGridTs(vbaSheet, XLSX_MIME),
  (err) => err instanceof GridDecodeSecurityError && err.code === 'unsafe_statement_workbook',
);

const formulaSheet = buildXlsx({
  sheetXml: `<worksheet><sheetData><row r="1"><c r="A1"><f>SUM(1,2)</f><v>3</v></c></row></sheetData></worksheet>`,
});
assert.throws(
  () => tryDecodeStatementGridTs(formulaSheet, XLSX_MIME),
  (err) => err instanceof GridDecodeSecurityError && err.code === 'statement_formulas_not_supported',
);

const multiSheet = buildXlsx({
  workbookXml: `<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="A" sheetId="1" r:id="rId1"/><sheet name="B" sheetId="2" r:id="rId2"/></sheets></workbook>`,
  sheetXml: `<worksheet><sheetData/></worksheet>`,
});
assert.throws(
  () => tryDecodeStatementGridTs(multiSheet, XLSX_MIME),
  (err) => err instanceof GridDecodeSecurityError && err.code === 'multiple_statement_sheets',
);

// 5. Binary .xls OLE2 magic bytes bypass TS decoder cleanly -> fallback
const xlsMagic = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00]);
assert.equal(tryDecodeStatementGridTs(xlsMagic, XLS_MIME).status, 'fallback');
assert.equal(tryDecodeStatementGridTs(xlsMagic, XLSX_MIME).status, 'fallback');

// 6. Parity check against actual raw_grid.py via Python 3 (if installed)
const pyCheck = spawnSync(
  'python3',
  [
    '-c',
    `
import base64, json, sys
sys.path.insert(0, "processing/native")
from statement_parser.native.raw_grid import decode_raw_grid
payload = json.loads(sys.stdin.read())
out = []
for item in payload:
    res = decode_raw_grid(base64.b64decode(item["b64"]), item["mime"])
    out.append(res)
print(json.dumps(out))
`,
  ],
  {
    input: JSON.stringify([
      { mime: CSV_MIME, b64: csvComplex.toString('base64') },
      { mime: XLSX_MIME, b64: Buffer.from(xlsxFixture).toString('base64') },
    ]),
    encoding: 'utf8',
  },
);
if (pyCheck.status === 0) {
  const [pyCsv, pyXlsx] = JSON.parse(pyCheck.stdout);
  assert.deepEqual(csvDecoded.grid, pyCsv, 'CSV output must match raw_grid.py identically');
  assert.deepEqual(xlsxDecoded.grid, pyXlsx, 'XLSX output must match raw_grid.py identically');
  console.log('PASS ts-grid-decode unit, security, routing, AND exact Python raw_grid.py parity');
} else {
  console.error('Python parity check failed:', pyCheck.stderr);
  process.exitCode = 1;
}
