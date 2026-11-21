"""Small learned text-column proposals; never interprets financial cells.

Only the fallback for unlabelled narrative columns uses this model. All other
source cells remain attached as auxiliary evidence. A proposal requires review;
neither its probability nor exact arithmetic verifies narrative semantics.
"""
from functools import lru_cache
import hashlib
import json
import math
from pathlib import Path
import re
import unicodedata

HASH_FEATURES = 64
FEATURE_VERSION = 1
MAX_ROWS = 64
MAX_CELL = 512


def features(header, cells):
    """Bounded shared training/inference features, independent of bank names."""
    cells = [str(c).strip()[:MAX_CELL] for c in cells[:MAX_ROWS] if str(c).strip()]
    if not cells:
        return None
    label = ''.join(c for c in unicodedata.normalize('NFKC', str(header)[:128]).casefold() if c.isalnum())
    vector = [0.0] * (HASH_FEATURES + 12)
    padded = '^' + label + '$'
    for n in (2, 3):
        for i in range(len(padded) - n + 1):
            index = int.from_bytes(hashlib.blake2s(padded[i:i+n].encode(), digest_size=4).digest(), 'big') % HASH_FEATURES
            vector[index] += 1
    norm = math.sqrt(sum(x*x for x in vector))
    if norm:
        vector = [x/norm for x in vector]
    total = max(1, sum(len(c) for c in cells))
    tokens = [w for c in cells for w in c.split()]
    ntokens = max(1, len(tokens))
    vector[HASH_FEATURES:] = [
        sum(ch.isalpha() for c in cells for ch in c)/total,
        sum(ch.isdigit() for c in cells for ch in c)/total,
        sum(ch.isspace() for c in cells for ch in c)/total,
        sum(not ch.isalnum() and not ch.isspace() for c in cells for ch in c)/total,
        min(1, sum(len(c.split()) for c in cells)/len(cells)/10),
        sum(ch.isupper() for c in cells for ch in c)/total,
        sum(w.isalpha() and len(w)>2 for w in tokens)/ntokens,
        sum(bool(re.search(r'[A-Za-z]',w) and re.search(r'\d',w)) for w in tokens)/ntokens,
        min(1, total/len(cells)/120),
        len(set(cells))/len(cells),
        sum(len(c.split())==1 for c in cells)/len(cells),
        sum('\n' in c for c in cells)/len(cells),
    ]
    return vector


def probability(model, vector):
    score = model['bias'] + sum(w*x for w,x in zip(model['weights'], vector))
    return 1/(1+math.exp(-max(-40, min(40, score))))


@lru_cache(maxsize=1)
def load_model():
    try:
        model = json.loads(Path(__file__).with_name('text_column_weights.json').read_text())
        if (model.get('feature_version') != FEATURE_VERSION or model.get('runtime_enabled') is not True
                or len(model.get('weights', [])) != HASH_FEATURES+12
                or not 0.5 < model.get('threshold', 2) < 1
                or not math.isfinite(model['bias'])
                or not all(math.isfinite(w) for w in model['weights'])):
            return None
        return model
    except (OSError, ValueError, TypeError, KeyError):
        return None


def status():
    model=load_model()
    return {'available':model is not None,'model':model['model_id'] if model else None,
            'scope':'narrative_column_proposal_only','financial_roles':False}


def nominate_text_column(headers, rows, candidates):
    """Abstain unless exactly one column is positive and all peers negative."""
    if not 2 <= len(candidates) <= 16 or len(rows) < 3:
        return None
    model = load_model()
    if model is None:
        return None
    probabilities = {}
    for c in candidates:
        vector = features(headers[c], [row[c] for row in rows[:MAX_ROWS]])
        if vector is None:
            return None
        probabilities[c] = probability(model, vector)
    accepted = [c for c,p in probabilities.items() if p >= model['threshold']]
    if len(accepted) != 1 or any(p > 1-model['threshold'] for c,p in probabilities.items() if c != accepted[0]):
        return None
    return accepted[0], {'model': model['model_id'], 'confidence': round(probabilities[accepted[0]], 4),
                         'scope': 'text_column_proposal_only', 'requires_review': True,
                         'sampled_rows': min(len(rows), MAX_ROWS)}


def movement_corridors(debits, credits, *, separation=25):
    """Learn split movement columns from independently reconciled links."""
    from statistics import median

    if not debits or not credits:
        return None
    debit, credit = median(debits), median(credits)
    return (debit, credit) if abs(debit - credit) >= separation else None
