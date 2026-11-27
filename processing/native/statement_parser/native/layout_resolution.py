"""Engine-neutral column resolution from printed cells, dates and exact arithmetic.

Labels nominate roles; they cannot override contradictory values. Inference never
chooses a decimal scale, fills a financial cell, drops a dated row or guesses a
currency. Only one complete interpretation may survive. Original cells are kept.
"""
from dataclasses import dataclass, field
from decimal import Decimal
from itertools import permutations
import re

from .financial import parse_money, parse_date, detect_currency, resolve_money_columns, AmbiguousMoneyFormat
from .statement_vocabulary import header_field, fuzzy_header_field, has_printed_amount_direction
from .layout_diagnostics import record_layout_check

EMPTY = ('','-','—','–')


@dataclass
class ColumnResolution:
    roles: dict
    inferred: tuple = ()
    directions: list = field(default_factory=list)
    description_columns: tuple = ()
    balance_links: int = 0
    auxiliary_columns: tuple = ()
    text_proposal: dict = field(default_factory=dict)

    def evidence(self):
        return {'version':1,'method':'printed_labels_and_exact_cell_constraints',
                'inferred_fields':list(self.inferred),'balance_links_checked':self.balance_links,
                'financial_roles_verified':self.balance_links>=2 or not set(self.inferred).intersection({'date','description','amount','debit','credit','balance'}),
                'quality_grade':'review' if self.text_proposal else 'verified' if self.balance_links>=2 else 'review' if self.inferred else 'labelled',
                **({'text_role_proposal':self.text_proposal} if self.text_proposal else {})}


def date_cell(value, context=''):
    from .statement_dates import parse_source_date
    for order in ('DMY','MDY'):
        try:
            parse_source_date(str(value).strip(),order,context=context)
            return True
        except ValueError as error:
            if str(error) in ('ambiguous_date_locale','statement_year_requires_review','unsupported_statement_calendar'):
                return True  # Date-shaped evidence still needs a user interpretation.
    return False


def _numeric_cell(value):
    # Detect shape without choosing a decimal scale. An ambiguous printed
    # number is still a numeric cell, never narration or an ignorable column.
    for separator in ('.',','):
        try:
            parse_money(value,separator)
            return True
        except ValueError:
            continue
    return False


def _fail(check, headers, rows, roles, missing=(), code='ambiguous_statement_columns'):
    record_layout_check(check,found=roles,missing=missing,cells=next(iter(rows),headers))
    raise ValueError(code)


def resolve_columns(headers, rows, *, context='', infer=True, widths=None, allow_balance_inference=True):
    """Return physical column indices. All candidates verify the entire ledger."""
    headers=list(headers);rows=[list(row) for row in rows]
    if not rows or not headers or len(headers)>64 or any(len(row)!=len(headers) for row in rows):
        _fail('geometry_cells',headers,rows,{},code='incomplete_table_row')
    roles={};inferred=[]
    for col,label in enumerate(headers):
        role=header_field(label,[row[col] for row in rows])
        if role is None:
            role=fuzzy_header_field(label)
            if role is not None:
                inferred.append(role)
        if not role:
            continue
        if role in roles:
            _fail('column_roles',headers,rows,roles)
        roles[role]=col
    # Native uploads are structured exports. Use explicit (including uniquely
    # identified header synonyms) roles and the posted amount/direction. An
    # auxiliary numeric field is not required to reconcile to the amount.
    # Never infer native monetary column roles from a running-balance chain.
    if not allow_balance_inference:
        if {'date','description'}.issubset(roles) and set(roles).intersection({'amount','debit','credit'}):
            if 'amount' in roles and set(roles).intersection({'debit','credit'}):
                _fail('column_roles',headers,rows,roles,{'amount'})
            return ColumnResolution(roles,tuple(inferred))
        _fail('column_roles',headers,rows,roles,{'date','description','amount'}-roles.keys(),code='native_transaction_requires_review')
    if not inferred and {'date','description'}.issubset(roles) and set(roles).intersection({'amount','debit','credit'}):
        unknown_numeric=False
        if 'balance' not in roles:
            for c in set(range(len(headers)))-set(roles.values()):
                cells=[row[c] for row in rows if str(row[c]).strip() not in EMPTY]
                if not cells:continue
                if all(_numeric_cell(cell) for cell in cells):
                    unknown_numeric=True;break
        if not unknown_numeric:
            return ColumnResolution(roles)
    if not infer:
        _fail('column_roles',headers,rows,roles,{'date','description','amount'}-roles.keys())
    from .evidence_policy import layout_inference_enabled
    if not layout_inference_enabled():
        _fail('column_roles',headers,rows,roles,{'date','description','amount'}-roles.keys(),code='layout_inference_disabled')
    occupied=set(roles.values())
    if 'date' not in roles:
        candidates=[c for c in range(len(headers)) if c not in occupied and all(date_cell(row[c],context) for row in rows)]
        if len(candidates)!=1:
            _fail('date_anchors',headers,rows,roles,{'date'})
        roles['date']=candidates[0];inferred.append('date');occupied.add(candidates[0])
    from .statement_dates import parse_source_date
    for row in rows:
        try:
            parse_source_date(row[roles['date']],context=context)
        except ValueError as exc:
            if str(exc) in ('ambiguous_date_locale','unsupported_statement_calendar'):
                record_layout_check('date_anchors',found=roles,cells=row)
                raise
    # Serial recognition is structural, not a requirement for a valid statement.
    for c in range(roles['date']):
        cells=[str(row[c]).strip() for row in rows]
        if c not in occupied and len(cells)>1 and all(re.fullmatch(r'\d{1,6}',x) for x in cells):
            numbers=[int(x) for x in cells]
            if len(set(numbers))==len(numbers) and all(abs(b-a)==1 for a,b in zip(numbers,numbers[1:])):
                if 'serial' not in roles:
                    roles['serial']=c;occupied.add(c);inferred.append('serial')
    numeric=[];texts=[]
    for c in range(len(headers)):
        if c in occupied:
            continue
        cells=[str(row[c]).strip() for row in rows if str(row[c]).strip() not in EMPTY]
        if not cells:
            continue
        if not all(_numeric_cell(cell) for cell in cells):
            if all(not date_cell(cell,context) for cell in cells):
                texts.append(c)
        else:
            numeric.append(c)
    desc_cols=();text_proposal={}
    if 'description' not in roles:
        if not texts:
            _fail('column_roles',headers,rows,roles,{'description'})
        sizes={c:widths[c] if widths is not None else max(len(str(row[c])) for row in rows) for c in texts}
        widest=[c for c in texts if sizes[c]==max(sizes.values())]
        from .text_column_candidate import nominate_text_column
        proposal=nominate_text_column(headers,rows,texts)
        if proposal and (len(widest)!=1 or proposal[0]!=widest[0]):
            selected,text_proposal=proposal
        else:
            if len(widest)!=1:_fail('column_roles',headers,rows,roles,{'description'})
            selected=widest[0]
        desc_cols=(selected,);roles['description']=selected;inferred.append('description')
    auxiliary=tuple(c for c in texts if c!=roles['description'])
    if set(roles).intersection({'amount','debit','credit'}) and not numeric and 'balance' not in roles and not set(inferred).intersection({'amount','debit','credit','balance'}):
        return ColumnResolution(roles,tuple(inferred),description_columns=desc_cols,auxiliary_columns=auxiliary,text_proposal=text_proposal)
    known_money={k:v for k,v in roles.items() if k in ('amount','debit','credit','balance')}
    numeric=sorted(set(numeric)|set(known_money.values()))
    if len(numeric)>6:
        _fail('column_roles',headers,rows,roles,{'amount'})
    currency=detect_currency(context+' '+' '.join(headers))
    if 'currency' in roles:
        codes={str(row[roles['currency']]).strip().upper() for row in rows if str(row[roles['currency']]).strip()}
        codes.discard('XXX')
        if len(codes)>1:
            _fail('amount_format',headers,rows,roles,code='multiple_statement_currencies')
        if codes:currency=next(iter(codes))
    tokens={str(c):[row[c] for row in rows] for c in numeric}
    try:
        formats=resolve_money_columns(tokens,currency=currency)
    except ValueError:
        _fail('amount_format',headers,rows,roles,code='inconsistent_amount_format')
    for c,decision in formats.items():
        if decision.requires_confirmation:
            record_layout_check('amount_format',found=roles,cells=rows[0])
            raise AmbiguousMoneyFormat(tokens[c],decision)
    values={c:[parse_money(row[c],formats[str(c)].decimal_separator,currency=currency) if str(row[c]).strip() not in EMPTY else Decimal(0) for row in rows] for c in numeric}
    from .statement_metadata import balance_evidence
    from .financial import current_statement_interpretation
    convention=current_statement_interpretation().get('amount_convention')
    endpoints={}
    for kind in ('opening','closing'):
        evidence=[x for x in balance_evidence(context) if x['kind']==kind and x.get('scope')=='statement']
        amounts={Decimal(x['amount']) for x in evidence if x.get('amount') is not None}
        if len(amounts)==1 and all(x.get('amount') is not None for x in evidence):
            endpoints[kind]=next(iter(amounts))
    solutions=[]
    from .date_policy import resolve_date_order
    policy=resolve_date_order([row[roles['date']] for row in rows],context=context)
    dates=[]
    for row in rows:
        try:dates.append(parse_source_date(row[roles['date']],policy.order,context))
        except ValueError as exc:
            if str(exc)!='statement_year_requires_review':raise
            dates.append(None)
    forward=list(range(len(rows)))
    orders=[indices for indices in (forward,list(reversed(forward)))
            if all(a<=b for a,b in zip([dates[i] for i in indices if dates[i]],[dates[i] for i in indices if dates[i]][1:]))]
    balance_candidates=[roles['balance']] if 'balance' in roles else numeric
    for balance in balance_candidates:
        if any(str(row[balance]).strip() in EMPTY for row in rows):
            continue
        other=[c for c in numeric if c!=balance]
        possibilities=[{'amount':c,'balance':balance} for c in other]
        possibilities.extend({'debit':d,'credit':c,'balance':balance} for d,c in permutations(other,2))
        for role in ('debit','credit'):
            if role in known_money and known_money[role]!=balance and ('credit' if role=='debit' else 'debit') not in known_money:
                possibilities.append({role:known_money[role],'balance':balance})
        for mapping in possibilities:
            if any(mapping.get(k)!=v for k,v in known_money.items()):
                continue
            for indices in orders:
                previous=endpoints.get('opening');directions=[None]*len(rows);links=0
                for i in indices:
                    if 'amount' in mapping:
                        amount=values[mapping['amount']][i]
                        if convention=='positive_debit' and not re.search(r'(?i)\b[CD]R\b',str(rows[i][mapping['amount']])):
                            amount=-amount
                        if not amount:
                            break
                        if previous is None:
                            if not convention and not has_printed_amount_direction(rows[i][mapping['amount']]):
                                delta=None  # Subsequent differences can prove the roles.
                            else:delta=amount
                        else:
                            delta=values[balance][i]-previous
                            if abs(delta)!=abs(amount) or ((convention or has_printed_amount_direction(rows[i][mapping['amount']])) and delta!=amount):
                                break
                    else:
                        debit=values[mapping['debit']][i] if 'debit' in mapping else Decimal(0)
                        credit=values[mapping['credit']][i] if 'credit' in mapping else Decimal(0)
                        if debit<0 or credit<0 or bool(debit)==bool(credit):
                            break
                        delta=credit-debit
                    if previous is not None:
                        if previous+delta!=values[balance][i]:
                            break
                        links+=1
                    directions[i]=None if delta is None else 'credit' if delta>0 else 'debit';previous=values[balance][i]
                else:
                    if endpoints.get('closing',previous)!=previous or links<2:
                        continue
                    candidate=(mapping,directions,links)
                    if not any(m==mapping and d==directions for m,d,_ in solutions):
                        solutions.append(candidate)
    if len(solutions)!=1:
        # A signed amount column does not require a running balance. Positive
        # cells share a sign convention only if the column actually prints it.
        if 'balance' not in known_money and len(numeric)==1:
            c=numeric[0]
            if convention or all(has_printed_amount_direction(row[c]) for row in rows) or any(values[c][i]<0 for i in range(len(rows))):
                roles['amount']=c
                inferred.extend(k for k in ('amount',) if k not in known_money)
                return ColumnResolution(roles,tuple(inferred),description_columns=desc_cols,auxiliary_columns=auxiliary,text_proposal=text_proposal)
        _fail('direction_evidence' if len(numeric)==1 else 'exact_balance_chain' if numeric else 'column_roles',headers,rows,roles,{'amount'},code='amount_direction_requires_review' if len(numeric)==1 else 'ambiguous_statement_columns')
    mapping,directions,links=solutions[0]
    for k,v in mapping.items():
        if k not in roles:
            inferred.append(k)
        roles[k]=v
    return ColumnResolution(roles,tuple(inferred),directions,desc_cols,links,auxiliary,text_proposal)


def inferred_csv_records(text, separator=None, *, source_context='', allow_balance_inference=True):
    """Find a rectangular ledger by date cells when header words are unfamiliar."""
    import csv
    import io
    from .statement_metadata import balance_evidence
    candidates=[]
    for delimiter in ([separator] if separator else [',',';','\t','|']):
        grid=list(csv.reader(io.StringIO(text),delimiter=delimiter))
        if len(grid)>250050:
            raise ValueError('csv_row_limit_exceeded')
        for start,row in enumerate(grid[:50]):
            if not 3<=len(row)<=64 or not any(date_cell(cell,source_context+'\n'+text[:30000]) for cell in row):
                continue
            header=grid[start-1] if start and len(grid[start-1])==len(row) else []
            if not header or any(date_cell(cell,text[:30000]) for cell in header) or len(set(header))!=len(header):
                header=[f'column_{c}' for c in range(len(row))]
            body=[]
            for values in grid[start:]:
                if not any(str(v).strip() for v in values) or values==header:
                    continue
                if balance_evidence(' '.join(values)):
                    continue
                body.append(values)
            try:
                resolved=resolve_columns(header,body,context=source_context+'\n'+text,allow_balance_inference=allow_balance_inference)
            except AmbiguousMoneyFormat:
                raise
            except ValueError as exc:
                if str(exc) in ('ambiguous_date_locale','statement_year_requires_review','amount_direction_requires_review','unsupported_statement_calendar'):
                    raise
                break
            candidates.append((header,body,resolved));break
    if len(candidates)!=1:
        _fail('column_roles',[],[],{}, {'date','description','amount'},code='native_transaction_requires_review' if not allow_balance_inference else ('statement_columns_not_detected' if not candidates else 'ambiguous_statement_columns'))
    return candidates[0]


def spatial_date_track(candidates, *, tolerance=28):
    """Return the best supported date corridor without requiring a header label."""
    if not candidates:
        return None
    clusters = []
    for coordinate in sorted(candidates):
        if not clusters or coordinate - clusters[-1][0] > tolerance:
            clusters.append([])
        clusters[-1].append(coordinate)
    best = max(clusters, key=lambda cluster: (len(cluster), -cluster[0]))
    return best[0], best[-1]


def recover_positioned_columns(analysis, decimal_mark):
    """Try geometry when recognized columns give incomplete source coverage."""
    from ..spatial_ledger import spatial_analysis

    return spatial_analysis(analysis, decimal_mark)
