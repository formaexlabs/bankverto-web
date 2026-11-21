"""Anonymous field-shape telemetry; never a bank-layout parser or word override."""
import re

_FIELD_SHAPES = (
    ('amount-direction', frozenset({'date', 'description', 'amount', 'type'})),
    ('signed-amount', frozenset({'date', 'description', 'amount'})),
    ('split-debit-credit', frozenset({'date', 'description', 'debit', 'credit'})),
)


def profile_for_fields(fields):
    fields = set(fields)
    matches = [(name, required) for name, required in _FIELD_SHAPES if required.issubset(fields)]
    if not matches:
        return {'profile_id': 'generic', 'profile_version': 1}
    name, _ = max(matches, key=lambda item: len(item[1]))
    return {'profile_id': name, 'profile_version': 1}


def routing_shape(text):
    # The source header alone can establish issuer routing context. Return only
    # bank/country prefixes, never account identifiers or full branch codes.
    header = []
    from .statement_vocabulary import detect_header_fields
    for line in str(text or '')[:2500].splitlines():
        if {'date', 'description'}.issubset(detect_header_fields(line)):
            break
        header.append(line)
    source = '\n'.join(header)
    tags = set()
    for prefix in re.findall(r'(?i)\bIFSC(?:\s+CODE)?\s*[:\-]?\s*([A-Z]{4})0[A-Z0-9]{6}\b', source):
        tags.add('ifsc:' + prefix.upper())
    for prefix in re.findall(r'(?i)\b(?:SWIFT|BIC)(?:\s+CODE)?\s*[:\-]?\s*([A-Z]{4})[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?\b', source):
        tags.add('bic:' + prefix.upper())
    for country in re.findall(r'(?i)\bIBAN\s*[:\-]?\s*([A-Z]{2})\d{2}[A-Z0-9 ]{10,32}', source):
        tags.add('iban:' + country.upper())
    for label in ('sort code', 'bsb'):
        if re.search(r'(?i)\b' + label + r'\s*[:\-]?\s*\d', source):
            tags.add(label.replace(' ', '_'))
    return sorted(tags)


def spatial_field_shape(*, has_balance, split=False):
    """Anonymous role evidence for headerless pages."""
    fields = {"date", "description", "balance"} if has_balance else {"date", "description"}
    fields.update({"debit", "credit"} if split else {"amount"})
    return tuple(sorted(fields))
