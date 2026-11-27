import {readFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {parentPort, workerData} from 'node:worker_threads';
import {loadPyodide} from 'pyodide';

const root = join(process.cwd(), 'processing', 'native');
const allowedErrors = new Set([
  'ambiguous_amount_format', 'ambiguous_date_locale', 'ambiguous_date_order',
  'inconsistent_date_order', 'amount_direction_requires_review', 'local_currency_review_required',
  'contradictory_amount_currency', 'transaction_limit_exceeded', 'native_transaction_requires_review',
]);

async function installPackage(python, subdirectory) {
  const entries = await readdir(join(root, subdirectory));
  python.FS.mkdirTree('/bankverto/' + subdirectory);
  for (const file of entries) {
    if (!/^[a-z_][a-z0-9_]*\.(?:py|json)$/i.test(file)) continue;
    const source = await readFile(join(root, subdirectory, file));
    python.FS.writeFile('/bankverto/' + subdirectory + '/' + file, source);
  }
}

try {
  const python = await loadPyodide({
    stdout: () => {}, stderr: () => {}, fullStdLib: false,
  });
  await installPackage(python, 'statement_parser');
  await installPackage(python, 'statement_parser/native');
  if (workerData.mime === 'application/vnd.ms-excel') await installPackage(python, 'xlrd');
  python.FS.writeFile('/bankverto/input', new Uint8Array(workerData.bytes));
  python.globals.set('original_filename', workerData.filename);
  python.globals.set('content_type', workerData.mime);
  python.globals.set('input_options', JSON.stringify(workerData.inputs));
  python.globals.set('raw_grid', workerData.rawGrid === true);
  const serialized = python.runPython(`
import json
import sys
from pathlib import Path

sys.path.insert(0, "/bankverto")
try:
    if raw_grid:
        from statement_parser.native.raw_grid import decode_raw_grid
        result = decode_raw_grid(Path("/bankverto/input").read_bytes(), content_type)
    else:
        from statement_parser.native.imports import parse_import
        source_kind, ledger, balances = parse_import(
            Path("/bankverto/input").read_bytes(), original_filename, content_type, json.loads(input_options)
        )
        result = {"kind": source_kind, "rows": ledger, "balances": balances}
except ValueError as error:
    result = {"error": str(error)}
json.dumps(result, allow_nan=False, separators=(",", ":"))
`);
  const result = JSON.parse(serialized);
  if (result.error) {
    parentPort.postMessage({error: allowedErrors.has(result.error) ? result.error : 'native_statement_needs_review'});
  } else {
    parentPort.postMessage(result);
  }
} catch {
  parentPort.postMessage({error:'native_parser_unavailable'});
}
