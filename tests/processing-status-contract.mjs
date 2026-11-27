import stylesheetContract from './stylesheet-contract.cjs';
const {styleSection}=stylesheetContract;
import fs from 'node:fs';
import assert from 'node:assert/strict';

const component=fs.readFileSync('app/components/ProcessingStatus.tsx','utf8');
const css=styleSection('route-refinements.css');
const dashboard=fs.readFileSync('app/(app)/dashboard/DashboardLive.tsx','utf8');

assert.match(component,/worker_claimed:'resume'/,'worker claims must not masquerade as uploading');
assert.match(component,/if\(progress>=60\)return 'enriching'/,'68% resume must map back to enrichment');
assert.match(component,/transform:\`scaleX\(\$\{percent\/100\}\)\`/,'determinate progress must render the actual fraction without animating layout');
assert.ok(component.includes('Step ${step} of ${PIPELINE.length}'),'status must show stage position');
assert.ok(component.includes('Attempt ${attemptCount}'),'retries must be visible rather than looking frozen');
assert.match(css,/grid-template-columns:repeat\(7,minmax\(0,1fr\)\)/,'desktop pipeline must use one clean seven-step row');
assert.match(css,/list-style:none/,'processing steps must not show browser default ordered-list numbers');
assert.match(css,/processing-copy\{display:grid/,'title and explanatory copy must be stacked instead of colliding');
assert.match(dashboard,/stage,attempts,continuations,started_at,updated_at,error_code/,'dashboard refresh must load ETA and attempt context');

console.log('processing status contract OK');

assert.match(component,/Estimating time remaining/,'ETA must calibrate from live checkpoint pace instead of inventing a fixed countdown');
assert.match(component,/startedAt/,'ETA must use active worker start telemetry');
assert.match(component,/label:'Organise'/,'processing copy must describe the task without provider branding');
assert.doesNotMatch(component,/NVIDIA|NIM|gpt-oss/i,'processing UI must not expose AI infrastructure branding');
assert.match(css,/background:var\(--paper\)/,'processing surface should use the light product surface instead of a heavy black box');

assert.match(css,/processing-compact\{width:min\(300px,100%\)/,'compact status must not stretch across the whole table cell');
assert.match(css,/processing-compact\.processing-completed[\s\S]*processing-track[\s\S]*display:none/,'completed compact status must not render a redundant full progress bar');

