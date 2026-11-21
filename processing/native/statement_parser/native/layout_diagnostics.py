"""Invocation-scoped structural diagnostics. No source values cross this boundary."""
from contextvars import ContextVar

_STATE = ContextVar('statement_layout_diagnostics', default=None)
FIELDS = frozenset({'date','value_date','description','reference','serial','debit','credit','amount','type','balance','currency'})
CHECKS = frozenset({'canonical_row','page_continuation','column_roles','date_anchors','amount_format','direction_evidence','exact_balance_chain','row_coverage','geometry_cells','language_pack','source_validation'})
RECOVERY_PROVIDERS = frozenset({'source_linked_qwen'})
RECOVERY_STATES = frozenset({'requested', 'compiled', 'rejected', 'unavailable'})
RECOVERY_FEEDBACK = frozenset({'candidate_rejected', 'source_ids', 'word_coverage',
    'financial_words_excluded', 'row_geometry', 'balance_chain', 'date_field'})


def masked_shape(cells):
    return '|'.join(''.join('9' if c.isdecimal() else 'A' if c.isalpha() else c if c in ' /.,:;()+-' else '?' for c in str(cell)[:32]) for cell in list(cells)[:12])[:160]


def record_layout_check(check, *, found=(), missing=(), cells=()):
    if check not in CHECKS:
        check='source_validation'
    _STATE.set({'failing_check':check,'roles_found':sorted(FIELDS.intersection(found)),
                'roles_missing':sorted(FIELDS.intersection(missing)), 'row_shape':masked_shape(cells)})


def layout_diagnostics():
    return dict(_STATE.get() or {})


def record_layout_recovery(provider, status, attempts, feedback=None, error_code=None):
    if (provider not in RECOVERY_PROVIDERS or status not in RECOVERY_STATES
            or type(attempts) is not int or not 0 <= attempts <= 2):
        return
    import re
    safe_error = isinstance(error_code, str) and bool(re.fullmatch(
        r'ai_(?:provider_(?:timeout|network_error|unavailable|http_[1-5][0-9]{2})|daily_quota_exhausted|rate_limit_unavailable)', error_code))
    _STATE.set({**(_STATE.get() or {}), 'recovery_provider': provider,
        'recovery_status': status, 'recovery_attempts': attempts,
        **({'recovery_feedback': feedback} if feedback in RECOVERY_FEEDBACK else {}),
        **({'recovery_error_code': error_code} if safe_error else {})})


def reset_layout_diagnostics():
    return _STATE.set(None)


def restore_layout_diagnostics(token):
    _STATE.reset(token)


def import_layout_diagnostics(value):
    if not isinstance(value,dict):
        return
    # Re-mask even pipe-provided strings; never trust a third-party error payload.
    record_layout_check(value.get('failing_check'),found=value.get('roles_found',()),missing=value.get('roles_missing',()))
    shape=value.get('row_shape')
    if isinstance(shape,str) and len(shape)<=160 and all(c in '9A /.,:;()+-|?' for c in shape):
        _STATE.set({**_STATE.get(),'row_shape':shape})
    record_layout_recovery(value.get('recovery_provider'), value.get('recovery_status'),
                           value.get('recovery_attempts'), value.get('recovery_feedback'), value.get('recovery_error_code'))
