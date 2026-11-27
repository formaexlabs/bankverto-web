const assert=require('node:assert/strict');
const fs=require('node:fs');
const overview=fs.readFileSync('app/(app)/dashboard/page.tsx','utf8');
const transactionPage=fs.readFileSync('app/(app)/transactions/TransactionsView.tsx','utf8');

assert(overview.includes(".from('transactions').select('id',{count:'exact',head:true})"),
 'review count must not fetch private financial narratives');
assert(overview.includes(".eq('workspace_id',personalId).eq('review_required',true)"),
 'transaction review count must be scoped to the personal workspace');
assert(overview.includes(".eq('workspace_id',personalId).in('status',['uploaded','queued','processing'])"),
 'in-pipeline count must cover all statements, not only recent files');
assert(overview.includes(".eq('workspace_id',personalId).in('status',['failed','awaiting_input','partial'])"),
 'failed/partial statement issues must cover the whole workspace');
assert(overview.includes("(issueCount??0)+(reviewCount??0)"),
 'attention total must combine failed statement and flagged transaction counts');
assert(overview.includes("reviewError||issueError?null"),
 'an unavailable count must not silently become zero');
assert(!overview.includes("recent.filter(doc=>['failed'"),
 'overview must not use the ten recent documents as a full-workspace total');
assert(overview.includes("href='/transactions?review=1'"),
 'pending financial rows must have a review destination');
assert(transactionPage.includes("p_review_only:review"),
 'review link must reach the server-side filtered search');
console.log('PASS workspace-scoped processing and review counts, genuine unavailable state, and review drilldown');
