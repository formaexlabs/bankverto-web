const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Static contract check for SECURITY DEFINER functions in canonical migrations:
// verifies our dry-run SQL isolation script exists and key privileged functions
// pin search_path.
const sqlCheckPath = path.join('tests', 'sql-isolation-check.sql');
assert.equal(fs.existsSync(sqlCheckPath), true, 'tests/sql-isolation-check.sql must exist');
const sqlCheck = fs.readFileSync(sqlCheckPath, 'utf8');
assert.match(sqlCheck, /\bBEGIN;/i);
assert.match(sqlCheck, /\bROLLBACK;/i, 'isolation script must always roll back');
assert.match(sqlCheck, /is_workspace_member/i);
assert.match(sqlCheck, /can_manage_financial_workspace/i);
assert.match(sqlCheck, /can_access_ca_document/i);
assert.match(sqlCheck, /can_access_ca_client/i);

const migDir = path.join('database', 'supabase', 'migrations');
const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql') && f >= '20261201').sort();
const violations = [];
for (const file of files) {
  const sql = fs.readFileSync(path.join(migDir, file), 'utf8');
  const re = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.([a-z0-9_]+)\s*\([\s\S]*?\$\$|\bLANGUAGE\s+sql[\s\S]*?;/gi;
  let match;
  while ((match = re.exec(sql)) !== null) {
    const snippet = match[0];
    if (/SECURITY\s+DEFINER/i.test(snippet) && !/SET\s+search_path/i.test(snippet)) {
      violations.push(`${file}:${match[1] || 'unknown'}`);
    }
  }
}
assert.deepEqual(violations, [], `SECURITY DEFINER functions missing SET search_path: ${violations.join(', ')}`);

console.log(`PASS SECURITY DEFINER static isolation contract (${files.length} recent migrations checked)`);
