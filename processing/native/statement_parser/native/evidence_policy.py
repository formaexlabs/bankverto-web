"""Source interpretation policy. Missing facts never become invented facts."""
import os
import re


def layout_inference_enabled():
    return os.getenv('BANKVERTO_LAYOUT_INFERENCE') == '1'


def section_direction(text):
    """Whole printed headings only, never words inside transaction narration."""
    normalized=re.sub(r'\s+',' ',str(text or '').strip().strip(':')).casefold()
    if normalized in {'purchases','card purchases','debits','withdrawals','money out','payments out','charges'}:
        return 'debit'
    if normalized in {'credits','deposits','money in','payments and refunds','payments received','refunds','payments & refunds'}:
        return 'credit'
    return None


def missing_fields(row):
    fields=[]
    if row.transaction_date is None:fields.append('transaction_date')
    if row.direction not in ('debit','credit'):fields.append('direction')
    if (row.extraction_evidence or {}).get('column_resolution',{}).get('financial_roles_verified') is False:
        fields.append('column_roles')
    return fields


def recover_directions(rows,context=''):
    """Use printed endpoints/balance differences only when the amount agrees."""
    from decimal import Decimal
    from .statement_metadata import balance_evidence
    from .ledger_order import resolve_ledger_order
    from .layout_diagnostics import record_layout_check
    ordered,order=resolve_ledger_order(rows)
    endpoints={}
    endpoint_evidence=[e for e in balance_evidence(context) if e.get("scope")=="statement"]
    currencies={e.get("currency") for e in endpoint_evidence if e.get("currency") not in (None,"XXX")}
    currencies.update(row.currency for row in rows if row.currency!="XXX")
    if len(currencies)>1:
        record_layout_check("exact_balance_chain");raise ValueError("conflicting_source_balances")
    for kind in ('opening','closing'):
        values={Decimal(e['amount']) for e in balance_evidence(context) if e.get('scope')=='statement' and e['kind']==kind and e.get('amount') is not None}
        if len(values)>1:
            record_layout_check('exact_balance_chain');raise ValueError('conflicting_source_balances')
        if values:endpoints[kind]=next(iter(values))
    if order in ('mixed','same_date','unverified_date_order'):
        return  # No chronological interpretation is asserted from missing facts.
    previous=endpoints.get('opening')
    for row in ordered:
        if previous is not None and row.running_balance is not None:
            delta=row.running_balance-previous
            if abs(delta)!=row.amount or row.direction in ('debit','credit') and delta!=(row.amount if row.direction=='credit' else -row.amount):
                record_layout_check('exact_balance_chain',found=('amount','balance'))
                raise ValueError('ledger_reconciliation_failed')
            if row.direction is None:
                row.direction='credit' if delta>0 else 'debit'
                row.extraction_evidence={**(row.extraction_evidence or {}),'direction_source':'exact_printed_balances'}
        previous=row.running_balance if row.running_balance is not None else (
            previous+(row.amount if row.direction=='credit' else -row.amount)
            if previous is not None and row.direction in ('debit','credit') else None)
    if ordered and 'closing' in endpoints and ordered[-1].running_balance is not None and ordered[-1].running_balance!=endpoints['closing']:
        record_layout_check('exact_balance_chain');raise ValueError('conflicting_source_balances')


_FURNITURE = re.compile(
    r"^(?:(?:opening|beginning|closing|ending|sweep|lien|uncleared)\s+balance|"
    r"(?:(?:balance\s+)?(?:brought|carried)\s+forward|[bc]\s*/\s*f)"
    r"|(?:page|transaction)\s+totals?|totals?(?:\s+(?:debits?|credits?|withdrawals?|deposits?))?"
    r"|(?:account|statement)\s+summary|summary|sweep|lien|uncleared|minimum amount due|"
    r"credit limit|available credit|reward points|interest rate|drawing power|sanction limit)"
    r"(?=\s|[:.]|$)", re.I,
)


def is_summary_furniture(text, *, has_transaction_date=False):
    """Treat labels as furniture only when a transaction date does not own the row."""
    if has_transaction_date or not (label := _FURNITURE.match(text.strip())):
        return False
    if label[0].casefold() in {"total", "totals", "summary", "sweep", "lien", "uncleared"}:
        suffix = text.strip()[label.end():].strip(" .:")
        return not suffix or bool(re.fullmatch(r"(?:(?:[A-Z]{3}|[£$€₹])\s*)?[+() 0-9,.\-]+", suffix))
    return True


def mark_review(row, reason, *fields):
    row["needs_review"] = True
    row.setdefault("review_reason", reason)
    row["review_fields"] = sorted(set(row.get("review_fields", ())) | set(fields))
