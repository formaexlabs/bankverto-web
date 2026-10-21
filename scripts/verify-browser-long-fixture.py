"""Read-only v37 extraction comparison; explicitly excludes live AI and queue."""
import argparse
from decimal import Decimal
import json
from pathlib import Path
import sys
import time

p = argparse.ArgumentParser()
p.add_argument('--processing-repo', required=True)
a = p.parse_args()
sys.path.insert(0, a.processing_repo)
from app.chunking import iter_pdf_chunks, offset_page_markers, EXTRACTION_PIPELINE_VERSION
from app.ocr_page_pipeline import extract_verified_pdf_page
from app.parser import parse_statement_text, validate_extraction_confidence

out = Path(__file__).resolve().parents[1] / 'docs/proofs/browser-acceptance-2026-10-21'
case = json.loads((out / 'expected.json').read_text())['cases'][0]
started = time.monotonic()
texts, pages = [], []
previous_pdf = previous_canonical = None
for start, end, pdf in iter_pdf_chunks((out/case['file']).read_bytes(), 7):
    text, engine = extract_verified_pdf_page(pdf, previous_pdf=previous_pdf,
        previous_canonical=previous_canonical, document_page_count=7)
    canonical = offset_page_markers(text, start-1)
    texts.append(canonical)
    pages.append({'page':start,'engine':engine,'rows':len(parse_statement_text(canonical))})
    previous_pdf, previous_canonical = pdf, text
rows = validate_extraction_confidence(parse_statement_text('\n'.join(texts)))
def expected(r):
    return r['date'], Decimal(r['amount']), r['direction'], r['currency'], Decimal(r['balance']), r['source_page']
def actual(r):
    return str(r.transaction_date), Decimal(str(r.amount)), r.direction, r.currency, Decimal(str(r.running_balance)), r.source_page
matches = [expected(e)==actual(r) for e,r in zip(case['rows'],rows)]
balance = Decimal(case['opening_balance'])
balance_ok = True
for r in rows:
    balance += Decimal(str(r.amount)) * (1 if r.direction=='credit' else -1)
    balance_ok &= balance==Decimal(str(r.running_balance))
result = {'scope':'Local production page-extraction and parsing path. No live AI, hosted persistence or browser/queue acceptance.',
          'pipeline':EXTRACTION_PIPELINE_VERSION,'expected_rows':len(case['rows']),'actual_rows':len(rows),
          'exact_financial_and_page_rows':sum(matches),'pages':pages,'balance_transitions_exact':balance_ok,
          'closing_balance':str(balance),'expected_closing_balance':case['closing_balance'],
          'elapsed_seconds':round(time.monotonic()-started,3),
          'passed':len(rows)==129 and all(matches) and balance_ok and balance==Decimal(case['closing_balance'])}
(out/'local-long-extraction.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result),flush=True)
sys.exit(0 if result['passed'] else 1)
