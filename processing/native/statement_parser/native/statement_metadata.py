"""Conservative, source-labelled statement balance evidence and exact reconciliation."""
import json
import re
from decimal import Decimal
from .financial import detect_currency, parse_money, parse_date
from .ledger_order import resolve_ledger_order

_LABELS = (
    (re.compile(r'^(?:alter\s+saldo|anfangssaldo|saldo\s+(?:iniziale|inicial)|solde\s+(?:initial|precedent|précédent)|beginsaldo)\b\s*[:|]?\s*(.*)$', re.I), 'opening', 'statement'),
    (re.compile(r'^(?:neuer\s+saldo|endsaldo|saldo\s+(?:finale|final)|solde\s+final|eindsaldo)\b\s*[:|]?\s*(.*)$', re.I), 'closing', 'statement'),
    (re.compile(r'^(opening|beginning|starting)\s*bal(?:ance)?\b\s*[:|]?\s*(.*)$', re.I), 'opening', 'statement'),
    (re.compile(r'^(closing|ending)\s*bal(?:ance)?\b\s*[:|]?\s*(.*)$', re.I), 'closing', 'statement'),
    (re.compile(r'^(previous\s+balance|brought\s+forward|b/?f|balance\s+(?:brought\s+forward|b/?f))\b\s*[:|]?\s*(.*)$', re.I), 'opening', 'page_carry'),
    (re.compile(r'^(carried\s+forward|c/?f|balance\s+(?:carried\s+forward|c/?f))\b\s*[:|]?\s*(.*)$', re.I), 'closing', 'page_carry'),
)
# Exact printed endpoint phrases only; no unlabelled amounts or bank defaults.
_GLOBAL_ENDPOINTS = {
    'opening': ('期初余额','期初餘額','Начальный остаток','Входящий остаток','ยอดยกมา','الرصيد الافتتاحي','مانده اول دوره','Saldo awal','Số dư đầu kỳ','Salio la mwanzo'),
    'closing': ('期末余额','期末餘額','Конечный остаток','Исходящий остаток','ยอดยกไป','الرصيد الختامي','مانده پایان دوره','Saldo akhir','Số dư cuối kỳ','Salio la mwisho'),
}
_LABELS += tuple((re.compile(r'^(?:'+ '|'.join(re.escape(label) for label in labels) + r')(?=\s|[:|]|$)\s*[:|]?\s*(.*)$', re.I),kind,'statement') for kind,labels in _GLOBAL_ENDPOINTS.items())
_PAGE = re.compile(r'^--- Page (\d+) ---$')


def bare_balance_label(value):
    """Recognize a printed label alone, without interpreting a financial value."""
    for pattern,kind,scope in _LABELS:
        match=pattern.match(str(value).strip())
        if match and not match.groups()[-1].strip():return kind,scope
    return None

def statement_period_evidence(text):
    """Only labelled statement periods count as coverage, never activity dates."""
    from .statement_dates import DATE_TOKEN_PATTERN
    date_token = DATE_TOKEN_PATTERN
    pattern = re.compile(
        r'(?:'
        r'(?:account\s+)?statement(?:\s+(?:period|from))?'
        r'|period\s*(?:of\s+statement|from)?'
        r'|from\s+date'
        r'|période\s+(?:du\s+relevé|du)|periodo\s+(?:del\s+estratto|dal)|zeitraum|statementperiode'
        r')\s*[:|]?\s*(' + date_token + r')'
        r'\s*(?:to(?:\s+date)?|through|au|al|bis|tot|[-–]|\|)\s*[:|]?\s*(' + date_token + r')',
        re.I,
    )
    matches = list(pattern.finditer(text[:30000]))
    from .statement_calendars import numeric_order_token
    numeric = [re.fullmatch(r'(\d{1,2})[/-](\d{1,2})[/-]\d{2,4}', numeric_order_token(token)) for match in matches for token in (match[1], match[2])]
    dmy = any(int(m[1]) > 12 and int(m[2]) <= 12 for m in numeric if m)
    mdy = any(int(m[2]) > 12 and int(m[1]) <= 12 for m in numeric if m)
    ambiguous = any(int(m[1]) != int(m[2]) and int(m[1]) <= 12 and int(m[2]) <= 12 for m in numeric if m)
    from .financial import current_statement_interpretation
    confirmed=current_statement_interpretation().get('statement_date_order')
    if confirmed and (dmy and confirmed!='DMY' or mdy and confirmed!='MDY'):
        raise ValueError('inconsistent_date_order')
    if dmy and mdy or ambiguous and not dmy and not mdy and not confirmed:
        return {'period_start': None, 'period_end': None, 'period_source': 'ambiguous'}
    order = confirmed or ('MDY' if mdy else 'DMY')
    periods = set()
    for match in matches:
        try:
            start, end = parse_date(match[1], order), parse_date(match[2], order)
            if start <= end and (end-start).days <= 732:
                periods.add((start.isoformat(), end.isoformat()))
        except (ValueError, TypeError):
            continue
    if len(periods) != 1:
        return {'period_start': None, 'period_end': None, 'period_source': 'ambiguous' if periods else 'unavailable'}
    start, end = next(iter(periods))
    return {'period_start': start, 'period_end': end, 'period_source': 'statement_label'}


def balance_evidence(text):
    evidence = []
    page = 1
    lines = text.splitlines()
    for index, raw in enumerate(lines):
        line = raw.strip().strip('|').strip().replace('**', '')
        marker = _PAGE.match(line)
        if marker:
            page = int(marker[1])
            continue
        if line.startswith('@@BALANCE\t'):
            try:
                item = json.loads(line.split('\t', 1)[1])
                if item['kind'] not in ('opening', 'closing'):
                    continue
                if item.get('amount') is not None:
                    item['amount'] = str(parse_money(item['amount'], '.'))
                item.setdefault('scope', 'statement')
                evidence.append(item)
            except (ValueError, KeyError, TypeError):
                continue
            continue

        matched = None
        for pattern, kind, scope in _LABELS:
            match = pattern.match(line)
            if match:
                matched = (match, kind, scope)
                break
        if not matched:
            continue

        match, kind, scope = matched
        value = match.groups()[-1].strip().strip('|').strip()
        source_text = line
        if not value and index + 1 < len(lines):
            value = lines[index + 1].strip().strip('|').strip()
            source_text = source_text + "\n" + value
        # Some banks print a booking date between the label and its amount.
        # Remove only an immediately adjacent, valid full date; extra prose or
        # multiple monetary values must remain ambiguous.
        dated_value = re.fullmatch(
            r'(\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|'
            r'\d{1,2}[ -][A-Za-z]{3,9}[ -]\d{4})\s+(.+)', value,
        )
        if dated_value:
            for order in ('DMY', 'MDY'):
                try:
                    parse_date(dated_value[1], order)
                    value = dated_value[2]
                    break
                except ValueError:
                    continue
        try:
            amount = str(parse_money(value))
        except ValueError:
            amount = None
        evidence.append({
            'kind': kind,
            'scope': scope,
            'amount': amount,
            'currency': detect_currency(value),
            'source_page': page,
            'source_text': source_text[:500],
        })
    return evidence

def balance_markers(page_texts, page_offset=0):
    markers = []
    for page, text in enumerate(page_texts, 1 + page_offset):
        for item in balance_evidence(text):
            item['source_page'] = page
            markers.append('@@BALANCE\t' + json.dumps(item, separators=(',', ':')))
    return '\n'.join(markers)


def _signed_amount(row):
    return row.amount if row.direction == 'credit' else -row.amount


def _verified_ledger_endpoints(ordered, currency, chronological):
    """Derive statement endpoints only when every printed running balance reconciles exactly."""
    if not ordered or currency == 'XXX' or not chronological:
        return None
    if any(row.running_balance is None or row.direction not in ('debit','credit') for row in ordered):
        return None
    first = ordered[0]
    opening = first.running_balance - _signed_amount(first)
    expected = opening
    for row in ordered:
        expected += _signed_amount(row)
        if expected != row.running_balance:
            return None
    return {
        'opening': opening,
        'closing': ordered[-1].running_balance,
        'opening_page': first.source_page,
        'closing_page': ordered[-1].source_page,
    }


def reconcile_statement(rows, text=''):
    evidence = balance_evidence(text)
    currencies = {row.currency for row in rows}
    currency = next(iter(currencies)) if len(currencies) == 1 else 'XXX'
    ordered, source_order = resolve_ledger_order(rows)
    chronological = source_order not in {"mixed", "same_date",'unverified_date_order'}
    result = {**statement_period_evidence(text), 'currency': currency, 'transaction_count': len(rows), 'opening_balance': None,
              'closing_balance': None, 'opening_check': 'unavailable', 'closing_check': 'unavailable',
              'opening_balance_source': None, 'closing_balance_source': None,
              'net_change_check': 'unavailable', 'source_order': source_order,
              'balance_evidence': evidence}
    totals = {}
    for row in rows:
        if row.direction not in ('debit','credit'):continue
        bucket = totals.setdefault(row.currency, {'debit': Decimal(0), 'credit': Decimal(0)})
        bucket[row.direction] += row.amount
    result['totals_by_currency'] = {ccy: {k: str(v) for k, v in values.items()} for ccy, values in totals.items()}
    for kind in ('opening', 'closing'):
        items = [
            item for item in evidence
            if item['kind'] == kind and item.get('scope', 'statement') == 'statement'
        ]
        amounts = {Decimal(item['amount']) for item in items if item['amount'] is not None}
        ambiguous = (len(amounts) != 1 or any(item['amount'] is None for item in items)
                     or any(item['currency'] not in ('XXX', currency) for item in items))
        if items and ambiguous:
            result[kind + '_check'] = 'ambiguous'
        elif items:
            result[kind + '_balance'] = str(next(iter(amounts)))
            result[kind + '_balance_source'] = 'statement_label'
            if not ordered or currency == 'XXX' or not chronological:
                result[kind + '_check'] = 'unverifiable'
                continue
            row = ordered[0] if kind == 'opening' else ordered[-1]
            if row.running_balance is None or row.direction not in ('debit','credit'):
                result[kind + '_check'] = 'unverifiable'
                continue
            balance = Decimal(result[kind + '_balance'])
            expected = balance + (row.amount if row.direction == 'credit' else -row.amount) if kind == 'opening' else balance
            result[kind + '_check'] = 'matched' if expected == row.running_balance else 'mismatch'
            if kind == 'opening' and expected == row.running_balance and row.confidence > .5:
                row.confidence = .99
                row.review_required = bool(row.review_fields)
    ledger = _verified_ledger_endpoints(ordered, currency, chronological)
    if ledger:
        if result['opening_balance'] is None and result['opening_check'] == 'unavailable':
            result['opening_balance'] = str(ledger['opening'])
            result['opening_check'] = 'matched'
            result['opening_balance_source'] = 'verified_ledger'
            evidence.append({
                'kind': 'opening', 'scope': 'ledger_derived',
                'amount': str(ledger['opening']), 'currency': currency,
                'source_page': ledger['opening_page'],
                'source_text': 'Derived exactly from first printed running balance and signed first transaction',
            })
        if result['closing_balance'] is None and result['closing_check'] == 'unavailable':
            result['closing_balance'] = str(ledger['closing'])
            result['closing_check'] = 'matched'
            result['closing_balance_source'] = 'verified_ledger'
            evidence.append({
                'kind': 'closing', 'scope': 'ledger_derived',
                'amount': str(ledger['closing']), 'currency': currency,
                'source_page': ledger['closing_page'],
                'source_text': 'Last printed running balance after exact full-ledger reconciliation',
            })

    if currency != 'XXX' and result['opening_balance'] is not None and result['closing_balance'] is not None and all(row.direction in ('debit','credit') for row in rows):
        net = totals[currency]['credit'] - totals[currency]['debit']
        result['net_change_check'] = 'matched' if Decimal(result['opening_balance']) + net == Decimal(result['closing_balance']) else 'mismatch'
    checks = (result['opening_check'], result['closing_check'], result['net_change_check'])
    if 'mismatch' in checks:
        result['reconciliation_status'] = 'mismatch'
    elif 'ambiguous' in checks:
        result['reconciliation_status'] = 'ambiguous'
    elif any(value == 'matched' for value in checks):
        result['reconciliation_status'] = 'matched'
    elif any(value == 'unverifiable' for value in checks):
        result['reconciliation_status'] = 'unverifiable'
    else:
        result['reconciliation_status'] = 'unavailable'
    if any(result[key] in ('mismatch', 'ambiguous') for key in ('opening_check', 'closing_check', 'net_change_check')):
        for row in rows:
            row.review_required = True
            row.confidence = min(row.confidence, .50)
    return result

