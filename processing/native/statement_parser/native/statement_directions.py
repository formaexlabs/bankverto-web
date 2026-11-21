"""Explicit printed direction cells/markers, never matches inside narration."""
import re
DEBIT_TYPES = frozenset(('debit','dr','withdrawal','withdrawal amt','d','s','soll','debe','doit','out','debito','débito','مدين','بدهکار','支出','借方','出金','출금'))
CREDIT_TYPES = frozenset(('credit','cr','deposit','deposit amt','c','h','haben','haber','avoir','in','credito','crédito','دائن','بستانکار','收入','贷方','貸方','入金','입금'))
# Only familiar accounting abbreviations/words are amount suffixes. IN/OUT are
# direction-cell values, not money syntax or a search through descriptions.
MONEY_MARKER_PATTERN = r'(?:CR|DR|D|C|S|H|Soll|Haben|Debe|Haber|Doit|Avoir)'
_PREFIX = re.compile(r'^(' + MONEY_MARKER_PATTERN + r')\.?\s+(?=\(?[+\-]?\d)', re.I)
_SUFFIX = re.compile(r'(?<=\d)\s+(' + MONEY_MARKER_PATTERN + r')\.?$', re.I)

def canonical_money_markers(text):
    def marker(match):
        return ('DR' if match[1].casefold() in DEBIT_TYPES else 'CR')
    text = _PREFIX.sub(lambda m: marker(m)+' ', text)
    return _SUFFIX.sub(lambda m: ' '+marker(m), text)
