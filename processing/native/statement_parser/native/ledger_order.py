"""Deterministic statement chronology from dates plus printed running balances."""
from __future__ import annotations


def signed_amount(row):
    if row.direction not in ("credit","debit"):
        raise ValueError("amount_direction_requires_review")
    return row.amount if row.direction == "credit" else -row.amount


def _ledger_score(rows):
    checked = matched = 0
    for previous, current in zip(rows, rows[1:]):
        if previous.running_balance is None or current.running_balance is None or current.direction not in ('debit','credit'):
            continue
        checked += 1
        matched += int(
            previous.running_balance + signed_amount(current)
            == current.running_balance
        )
    return checked, matched


def resolve_ledger_order(rows):
    """Return (chronological_rows, source_order_label).

    Date order wins when it is unambiguous. When every row shares the same date,
    printed running-balance arithmetic may establish a unique order. Mixed date
    sequences are never silently reordered from balance evidence alone.
    """
    source = list(rows)
    if len(source) < 2:
        return source, "single"

    dates = [row.transaction_date for row in source]
    if any(value is None for value in dates):
        checked,matched=_ledger_score(source)
        reverse=list(reversed(source));r_checked,r_matched=_ledger_score(reverse)
        if checked and matched==checked and not(r_checked and r_matched==r_checked):
            return source,'ledger_ascending'
        if r_checked and r_matched==r_checked and not(checked and matched==checked):
            return reverse,'ledger_descending'
        return source,'unverified_date_order'
    ascending = all(a <= b for a, b in zip(dates, dates[1:]))
    descending = all(a >= b for a, b in zip(dates, dates[1:]))
    distinct = len(set(dates)) > 1

    if distinct and ascending and not descending:
        return source, "ascending"
    if distinct and descending and not ascending:
        return list(reversed(source)), "descending"
    if not ascending and not descending:
        return source, "mixed"

    # Same-date ledgers cannot be ordered by the date column. Accept balance
    # evidence only if exactly one direction fully reconciles.
    reverse = list(reversed(source))
    source_checked, source_matched = _ledger_score(source)
    reverse_checked, reverse_matched = _ledger_score(reverse)
    source_exact = source_checked > 0 and source_checked == source_matched
    reverse_exact = reverse_checked > 0 and reverse_checked == reverse_matched

    if source_exact and not reverse_exact:
        return source, "ledger_ascending"
    if reverse_exact and not source_exact:
        return reverse, "ledger_descending"
    return source, "same_date"


def locate_balance_faults(rows):
    """Exact residual patterns identify review candidates, never repairs.

    A direction-flip pattern can also describe a missing row/amount error. It
    is deliberately labelled possible; canonical values are never overwritten.
    """
    source = list(rows)
    ordered, order = resolve_ledger_order(source)
    if order == 'mixed':
        return {}
    differences = [None]
    for previous, current in zip(ordered, ordered[1:]):
        if previous.running_balance is None or current.running_balance is None or previous.currency != current.currency or current.currency == 'XXX' or current.direction not in ('debit','credit'):
            differences.append(None)
        else:
            differences.append(current.running_balance - previous.running_balance - signed_amount(current))
    result = {}
    for index in range(1, len(ordered) - 1):
        difference, following = differences[index:index + 2]
        if difference in (None, 0) or following is None:
            continue
        if following == -difference:
            kind = 'balance_cell'
        elif following == 0 and abs(difference) == 2 * ordered[index].amount:
            kind = 'possible_direction_flip'
        elif following == 0:
            kind = 'amount_or_missing_row'
        else:
            continue
        original_index = next(i for i, row in enumerate(source) if row is ordered[index])
        result[original_index] = {'class': kind, 'auto_applied': False,
                                  'requires_source_review': True}
    return result
