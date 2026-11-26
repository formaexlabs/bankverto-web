"""Native bank exports: deterministic amounts, bounded input, no active content.

One account per upload. Unsupported variants fail closed; XML here means
ISO 20022 camt.053, not arbitrary XML. No importer evaluates formulas or code.
"""
import csv
import io
import json
import posixpath
import re
import zipfile
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from xml.etree import ElementTree as ET

from .financial import _CURRENCY_CODES
from .merchant import normalize_narration, normalized_merchant_name
from .parser import ParsedTransaction, parse_csv_bytes, validate_extraction_confidence
from .statement_vocabulary import header_field

MAX_BYTES = 25 * 1024 * 1024
MAX_ROWS = 100_000
MAX_XML_NODES = 1_000_000
MAX_UNPACKED = 64 * 1024 * 1024
NATIVE_MIMES = {
    'ofx': 'application/x-ofx', 'qfx': 'application/x-qfx',
    'xml': 'application/xml', 'mt940': 'application/x-mt940',
    'sta': 'application/x-mt940',
    'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'xls': 'application/vnd.ms-excel',
}


def _text(data):
    if not data or len(data) > MAX_BYTES:
        raise ValueError('file_size_limit_exceeded')
    encoding = 'utf-16' if data.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig'
    try:
        result = data.decode(encoding)
    except UnicodeDecodeError:
        result = data.decode('cp1252')
    if '\x00' in result:
        raise ValueError('invalid_native_statement')
    return result


def _xml(text):
    # Decode first so UTF-16/32 cannot hide a DTD/entity declaration.
    if re.search(r'<!\s*(?:DOCTYPE|ENTITY)', text, re.I):
        raise ValueError('unsafe_statement_xml')
    try:
        root = ET.fromstring(text)
    except (ET.ParseError, ValueError):
        raise ValueError('invalid_native_statement') from None
    count = 0
    stack = [(root, 0)]
    while stack:
        node, depth = stack.pop()
        count += 1
        if depth > 64 or count > MAX_XML_NODES:
            raise ValueError('statement_import_limit_exceeded')
        node.tag = node.tag.rsplit('}', 1)[-1]
        stack.extend((child, depth + 1) for child in node)
    return root


def _one(node, path, *, optional=False):
    found = node.findall(path)
    if not found and optional:
        return None
    if len(found) != 1:
        raise ValueError('invalid_native_statement')
    return found[0]


def _value(node, path, *, optional=False):
    element = _one(node, path, optional=optional)
    if element is None:
        return ''
    return (element.text or '').strip()


def _currency(value):
    if value not in _CURRENCY_CODES:
        raise ValueError('invalid_currency')
    return value


def _decimal(value, *, comma=False):
    pattern = r'[+-]?\d+(?:,\d{0,4})?' if comma else r'[+-]?\d+(?:\.\d{1,4})?'
    if not re.fullmatch(pattern, str(value)) or len(str(value)) > 24:
        raise ValueError('invalid_transaction_amount')
    result = Decimal(str(value).replace(',', '.'))
    if not result.is_finite() or abs(result) >= Decimal('100000000000000'):
        raise ValueError('invalid_transaction_amount')
    return result


def _row(day, raw, signed, currency, index, *, reference=None, value_day=None, direction=None):
    if len(raw) > 16_000:
        raise ValueError('statement_import_limit_exceeded')
    raw = raw.strip()
    description = normalize_narration(raw)
    if not description:
        # The source omitted a payee. A neutral label is explicitly flagged.
        description = 'Bank transaction'
    row = ParsedTransaction(day, raw, normalized_merchant_name(description), description,
                            abs(signed), currency, direction or ('debit' if signed.is_signed() else 'credit'),
                            .90, None, index, True, value_date=value_day,
                            bank_reference=reference or None, statement_sequence=index)
    row.extraction_evidence = {'native_import': True, 'source_record': index}
    if not raw:
        row.review_fields = ('merchant_name',)
    return row


def _finish(rows, kind, *, opening=None, closing=None, period=None):
    if not rows:
        raise ValueError('no_transactions_detected')
    if len(rows) > MAX_ROWS:
        raise ValueError('transaction_limit_exceeded')
    currencies = {r.currency for r in rows}
    if len(currencies) != 1:
        raise ValueError('multiple_statement_currencies')
    # Duplicate bank IDs may be legitimate across accounts, but this importer
    # accepts a single account. Never silently delete or double-count a record.
    ids = [r.bank_reference for r in rows if r.bank_reference]
    if len(ids) != len(set(ids)):
        raise ValueError('duplicate_native_transaction_id')
    markers = [f'@@SOURCE_ROW_COUNT\t{len(rows)}']
    currency = rows[0].currency
    if opening is not None and closing is not None:
        net = sum((r.amount if r.direction == 'credit' else -r.amount for r in rows), Decimal(0))
        if opening + net != closing:
            raise ValueError('ledger_reconciliation_failed')
    for label, value in [('opening', opening), ('closing', closing)]:
        if value is not None:
            markers.append('@@BALANCE\t' + json.dumps({'kind':label, 'amount':str(value),
                'currency':currency, 'scope':'statement', 'source_page':1}))
    if period:
        markers.append(f'Statement period: {period[0]} to {period[1]}')
    return validate_extraction_confidence(rows), {
        'format':kind, 'pages':None, 'engine':kind+'-parser',
        'extractor_version':'native-statements-v1', '_quality_text':'\n'.join(markers),
        'balance_evidence':{'currency':currency,
                            'opening_balance':format(opening, 'f') if opening is not None else None,
                            'closing_balance':format(closing, 'f') if closing is not None else None},
        'native_import':{'version':1, 'records':len(rows), 'account_scope':'single',
                         'balance_verified':opening is not None and closing is not None},
    }


def _ofx_date(token):
    if not re.fullmatch(r'\d{8}(?:\d{6}(?:\.\d{1,6})?(?:\[[+-]?\d+(?:\.\d+)?:[^\]]+\])?)?', token):
        raise ValueError('invalid_transaction_date')
    try:
        return datetime.strptime(token[:14], '%Y%m%d%H%M%S').date() if len(token)>8 else datetime.strptime(token, '%Y%m%d').date()
    except ValueError:
        raise ValueError('invalid_transaction_date') from None


def parse_ofx(data):
    text = _text(data)
    match = re.search(r'<OFX(?:\s[^>]*)?>', text, re.I)
    if not match:
        raise ValueError('invalid_native_statement')
    if re.search(r'<!\s*(?:DOCTYPE|ENTITY)', text, re.I):
        raise ValueError('unsafe_statement_xml')
    header, body = text[:match.start()], text[match.start():]
    # OFX 1.x SGML omits leaf end-tags. Only this declared encoding gets
    # normalization; malformed OFX 2.x XML is never repaired as SGML.
    if re.search(r'(?im)^DATA:OFXSGML\s*$', header):
        body = re.sub(r'<([A-Z][A-Z0-9]*)>([^<]+)(?=<(?!/\1\s*>))',
                      lambda m: m[0] + '</'+m[1]+'>' if m[2].strip() else m[0], body)
        # Literal ampersands are common in legacy SGML leaf text.
        body = re.sub(r'&(?!#\d+;|#x[0-9a-fA-F]+;|amp;|lt;|gt;|quot;|apos;)', '&amp;', body)
    root = _xml(body)
    if root.tag != 'OFX':
        raise ValueError('invalid_native_statement')
    for status in root.findall('.//STATUS'):
        if _value(status, 'CODE') != '0':
            raise ValueError('native_statement_provider_error')
    statements = root.findall('.//STMTRS') + root.findall('.//CCSTMTRS')
    if len(statements) != 1:
        raise ValueError('multiple_logical_statements_detected')
    statement = statements[0]
    currency = _currency(_value(statement, 'CURDEF'))
    account = _one(statement, 'BANKACCTFROM' if statement.tag == 'STMTRS' else 'CCACCTFROM')
    if not _value(account, 'ACCTID'):
        raise ValueError('invalid_native_statement')
    transactions = _one(statement, 'BANKTRANLIST')
    rows = []
    for index, tx in enumerate(transactions.findall('STMTTRN'), 1):
        if index > MAX_ROWS:
            raise ValueError('transaction_limit_exceeded')
        if tx.find('CORRECTFITID') is not None or tx.find('CURRENCY') is not None or tx.find('ORIGCURRENCY') is not None:
            raise ValueError('unsupported_native_statement_variant')
        reference = _value(tx, 'FITID')
        if not reference or len(reference) > 255:
            raise ValueError('invalid_native_statement')
        raw = ' '.join(filter(None, [_value(tx,'NAME',optional=True), _value(tx,'MEMO',optional=True)]))
        rows.append(_row(_ofx_date(_value(tx,'DTPOSTED')), raw,
                         _decimal(_value(tx,'TRNAMT')), currency,index,reference=reference))
        transaction_code = _value(tx, 'TRNTYPE', optional=True).strip().upper()
        if transaction_code:
            if not re.fullmatch(r'[A-Z0-9_]{1,32}', transaction_code):
                raise ValueError('invalid_native_statement')
            if transaction_code == 'HOLD':
                raise ValueError('unbooked_native_statement_entry')
            rows[-1].extraction_evidence['native_transaction_type'] = {'standard':'ofx', 'code':transaction_code}
    # Pending STMTTRNP records are not booked ledger transactions.
    ledger = statement.find('LEDGERBAL')
    closing = _decimal(_value(ledger, 'BALAMT')) if ledger is not None else None
    start, end = _ofx_date(_value(transactions,'DTSTART')), _ofx_date(_value(transactions,'DTEND'))
    if start > end:
        raise ValueError('invalid_transaction_date')
    # An OFX ledger balance is an as-of balance; it may be newer than the
    # requested transaction period. Never present that as the period end.
    if ledger is not None:
        as_of = _value(ledger, 'DTASOF', optional=True)
        if not as_of or _ofx_date(as_of) != end or any(not start <= r.transaction_date <= end for r in rows):
            closing = None
    return _finish(rows,'ofx',closing=closing,period=(start,end))


def _camt_day(node, path, *, optional=False):
    parent = _one(node,path,optional=optional)
    if parent is None:
        return None
    value = _value(parent,'Dt',optional=True) or _value(parent,'DtTm',optional=True)
    try:
        # A booking date is local source evidence; do not shift it through UTC.
        if not re.match(r'^\d{4}-\d{2}-\d{2}(?:$|T)',value):
            raise ValueError()
        if len(value)>10:
            datetime.fromisoformat(value.replace('Z','+00:00'))
        return date.fromisoformat(value[:10])
    except ValueError:
        raise ValueError('invalid_transaction_date') from None


def parse_camt(data):
    root = _xml(_text(data))
    if root.tag != 'Document':
        raise ValueError('unsupported_statement_xml')
    message = _one(root, 'BkToCstmrStmt')
    statements = message.findall('Stmt')
    if len(statements) != 1:
        raise ValueError('multiple_logical_statements_detected')
    statement = statements[0]
    account = _one(statement,'Acct')
    account_currency = _value(account,'Ccy',optional=True)
    if account_currency:
        _currency(account_currency)
    if not list(_one(account,'Id')):
        raise ValueError('invalid_native_statement')
    rows=[]
    for index, entry in enumerate(statement.findall('Ntry'),1):
        if index > MAX_ROWS:
            raise ValueError('transaction_limit_exceeded')
        status = _one(entry,'Sts')
        if ((status.text or '').strip() or _value(status,'Cd',optional=True)) != 'BOOK':
            raise ValueError('unbooked_native_statement_entry')
        money = _one(entry,'Amt')
        currency = _currency(money.get('Ccy',''))
        if account_currency and account_currency != currency:
            raise ValueError('multiple_statement_currencies')
        amount = _decimal((money.text or '').strip())
        direction = _value(entry,'CdtDbtInd')
        if amount < 0 or direction not in ('CRDT','DBIT'):
            raise ValueError('invalid_direction')
        # Keep one booked ledger entry as one row, including batched details.
        # Transaction amounts inside NtryDtls are NOT added again.
        details = entry.findall('NtryDtls/TxDtls')
        descriptions = [v.text.strip() for v in entry.findall('AddtlNtryInf') if v.text and v.text.strip()]
        for detail in details:
            descriptions.extend(v.text.strip() for path in ('AddtlTxInf','RmtInf/Ustrd',
                'RltdPties/Dbtr/Nm','RltdPties/Cdtr/Nm','RltdPties/Dbtr/Pty/Nm','RltdPties/Cdtr/Pty/Nm')
                for v in detail.findall(path) if v.text and v.text.strip())
        reference = _value(entry,'AcctSvcrRef',optional=True) or _value(entry,'NtryRef',optional=True)
        if reference in ('NOTPROVIDED','NONREF'):
            reference=''
        row=_row(_camt_day(entry,'BookgDt'), ' '.join(descriptions),
            amount if direction=='CRDT' else -amount,currency,index,reference=reference,
            value_day=_camt_day(entry,'ValDt',optional=True),
            direction='credit' if direction=='CRDT' else 'debit')
        row.extraction_evidence['batched_detail_count']=len(details)
        rows.append(row)
    balances={}
    for balance in statement.findall('Bal'):
        code=_value(balance,'Tp/CdOrPrtry/Cd',optional=True)
        if code not in ('OPBD','CLBD'):
            continue
        money=_one(balance,'Amt');ccy=_currency(money.get('Ccy',''))
        if rows and ccy != rows[0].currency:
            raise ValueError('multiple_statement_currencies')
        value=_decimal((money.text or '').strip());direction=_value(balance,'CdtDbtInd')
        if value<0 or direction not in ('CRDT','DBIT') or code in balances:
            raise ValueError('invalid_native_statement')
        balances[code]=value if direction=='CRDT' else -value
    return _finish(rows,'camt053',opening=balances.get('OPBD'),closing=balances.get('CLBD'))


def _mt_date(token):
    # SWIFT uses a two-digit year. Explicitly support 1970–2069, independent
    # of the host runtime's strptime pivot.
    try:
        year=int(token[:2]);year+=1900 if year>=70 else 2000
        return date(year,int(token[2:4]),int(token[4:6]))
    except (ValueError,IndexError):
        raise ValueError('invalid_transaction_date') from None


def parse_mt940(data):
    text=_text(data).replace('\r\n','\n').replace('\r','\n')
    # SWIFT envelopes contain a text block; reject anything outside a complete
    # single statement rather than accepting a partial message.
    if text.startswith('{'):
        m=re.fullmatch(r'(?s)\{1:[^}]*\}(?:\{2:[^}]*\})?(?:\{3:.*?\})?\{4:\s*\n(.*?)\n-\}(?:\{5:.*\})?\s*',text)
        if not m:
            raise ValueError('invalid_native_statement')
        text=m[1]
    fields=[]
    for line in text.splitlines():
        match=re.match(r'^:(\d{2}[A-Z]?):(.*)$',line)
        if match:
            fields.append([match[1],match[2]])
        elif fields and line.strip():
            fields[-1][1]+='\n'+line
        elif line.strip():
            raise ValueError('invalid_native_statement')
    def singleton(tag):
        values=[value for key,value in fields if key==tag]
        if len(values)!=1:
            raise ValueError('multiple_logical_statements_detected')
        return values[0]
    singleton('20');singleton('25');singleton('28C')
    if any(tag in ('60M','62M') for tag,_ in fields):
        raise ValueError('incomplete_native_statement')
    def balance(tag):
        m=re.fullmatch(r'([CD])(\d{6})([A-Z]{3})(\d+,\d{0,4})',singleton(tag).strip())
        if not m:
            raise ValueError('invalid_native_statement')
        return _mt_date(m[2]),_currency(m[3]),_decimal(m[4],comma=True)*(1 if m[1]=='C' else -1)
    start,currency,opening=balance('60F');end,end_currency,closing=balance('62F')
    if currency!=end_currency or start>end:
        raise ValueError('invalid_native_statement')
    rows=[];pending=None;opened=False;closed=False
    for tag,value in fields:
        if tag=='60F': opened=True
        elif tag=='62F': closed=True
        elif tag=='61':
            if not opened or closed:
                raise ValueError('invalid_native_statement')
            m=re.fullmatch(r'(\d{6})(\d{4})?(R?[CD])([A-Z])?(\d+,\d{0,4})([NSF][A-Z0-9]{3})([^\n]*)(?:\n(.*))?',value,re.S)
            if not m:
                raise ValueError('invalid_native_statement')
            value_day=_mt_date(m[1]);day=value_day
            if m[2]:
                candidates=[]
                for year in (value_day.year-1,value_day.year,value_day.year+1):
                    try: candidates.append(date(year,int(m[2][:2]),int(m[2][2:])))
                    except ValueError: pass
                if not candidates:
                    raise ValueError('invalid_transaction_date')
                day=min(candidates,key=lambda d:abs((d-value_day).days))
                if abs((day-value_day).days)>183:
                    raise ValueError('invalid_transaction_date')
            signed=_decimal(m[5],comma=True)
            if m[3] in ('D','RC'): signed=-signed
            refs=m[7].split('//');reference=refs[-1].strip()
            if reference in ('NONREF','NOTPROVIDED',''): reference=None
            pending=_row(day,m[8] or '',signed,currency,len(rows)+1,reference=reference,value_day=value_day,
                direction='debit' if m[3] in ('D','RC') else 'credit')
            rows.append(pending)
            if len(rows)>MAX_ROWS: raise ValueError('transaction_limit_exceeded')
        elif tag=='86':
            if pending is not None and not closed:
                pending.merchant_raw=' '.join(filter(None,(pending.merchant_raw,value.strip())))
                if len(pending.merchant_raw)>16000: raise ValueError('statement_import_limit_exceeded')
                pending.description=normalize_narration(pending.merchant_raw)
                pending.merchant_name=normalized_merchant_name(pending.description)
        elif tag not in ('20','21','25','28C','64','65','90D','90C'):
            raise ValueError('unsupported_native_statement_variant')
    return _finish(rows,'mt940',opening=opening,closing=closing,period=(start,end))


def _sheet_csv(values):
    """Reuse the validated localized CSV schema and strict all-row checks."""
    output=io.StringIO(newline='');writer=csv.writer(output)
    count=0
    numeric_columns = {}
    invalid_numeric_columns = set()
    for record in values:
        count+=1
        if count>MAX_ROWS+50 or len(record)>256:
            raise ValueError('statement_import_limit_exceeded')
        logical = [header_field(str(value or '')) for value in record]
        if 'date' in logical and any(key in logical for key in ('amount','debit','credit','combined')):
            numeric_columns = {i:('amount' if key == 'combined' else key) for i,key in enumerate(logical)
                               if key in ('amount','debit','credit','balance','combined')}
        else:
            for index in numeric_columns:
                value = record[index] if index < len(record) else None
                if value not in (None,'','-','—') and (isinstance(value,bool) or not isinstance(value,(int,float,Decimal))):
                    invalid_numeric_columns.add(index)
        writer.writerow(record)
        if output.tell()>MAX_UNPACKED:
            raise ValueError('statement_import_limit_exceeded')
    # Typed Excel numbers already have an explicit decimal representation.
    # Preserve that evidence; localized text cells still need column resolution.
    formats={name:'.' for index,name in numeric_columns.items() if index not in invalid_numeric_columns}
    return parse_csv_bytes(output.getvalue().encode('utf-8'),money_formats=formats)


def _xlsx_rows(data):
    """Read OOXML values directly: preserve numeric lexical precision.

    Accept a single visible data sheet; reject formulas, macros, embedded
    objects, links, hidden data and ambiguous multi-sheet workbooks. Package
    member names are never extracted to disk and never used as filesystem paths.
    """
    try:
        archive=zipfile.ZipFile(io.BytesIO(data))
        infos=archive.infolist()
        names=[item.filename for item in infos]
        if len(infos)>2048 or len(set(names))!=len(names) or sum(i.file_size for i in infos)>MAX_UNPACKED:
            raise ValueError('statement_import_limit_exceeded')
        if any(i.flag_bits & 1 for i in infos):
            raise ValueError('unsupported_encrypted_workbook')
        if any('vba' in n.lower() or n.startswith(('xl/externalLinks/','xl/embeddings/')) for n in names):
            raise ValueError('unsafe_statement_workbook')
        def read_xml(name):
            if name not in names:
                raise ValueError('invalid_native_statement')
            raw=archive.read(name)
            # XML package parts must be UTF-8/UTF-16 with an explicit BOM.
            return _xml(_text(raw))
        workbook=read_xml('xl/workbook.xml')
        props=workbook.find('workbookPr')
        epoch1904=props is not None and props.get('date1904') in ('1','true')
        relationships=read_xml('xl/_rels/workbook.xml.rels')
        if any(r.get('TargetMode')=='External' for r in relationships):
            raise ValueError('unsafe_statement_workbook')
        rels={r.get('Id'):r for r in relationships}
        sheets=workbook.findall('sheets/sheet')
        if len(sheets)!=1 or sheets[0].get('state','visible')!='visible':
            raise ValueError('multiple_statement_sheets')
        relationship_id=sheets[0].get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')
        relationship=rels.get(relationship_id)
        if relationship is None or not relationship.get('Type','').endswith('/worksheet'):
            raise ValueError('invalid_native_statement')
        target=relationship.get('Target','')
        sheet_path=posixpath.normpath(target.lstrip('/') if target.startswith('/') else posixpath.join('xl',target))
        if not sheet_path.startswith('xl/worksheets/'):
            raise ValueError('unsafe_statement_workbook')
        sheet=read_xml(sheet_path)
        if any(col.get('hidden') in ('1','true') for col in sheet.findall('cols/col')):
            raise ValueError('hidden_statement_data')
        if sheet.find('sheetProtection') is not None:
            raise ValueError('unsupported_encrypted_workbook')
        if sheet.find('.//f') is not None:
            raise ValueError('statement_formulas_not_supported')
        strings=[]
        if 'xl/sharedStrings.xml' in names:
            strings=[''.join(n.text or '' for n in si.iter('t')) for si in read_xml('xl/sharedStrings.xml').findall('si')]
        date_styles=set()
        if 'xl/styles.xml' in names:
            styles=read_xml('xl/styles.xml')
            custom={int(f.get('numFmtId')):f.get('formatCode','') for f in styles.findall('numFmts/numFmt')}
            for index,style in enumerate(styles.findall('cellXfs/xf')):
                num=int(style.get('numFmtId','0'))
                fmt=re.sub(r'"[^"]*"|\\.|\[[^\]]*\]','',custom.get(num,''))
                if num in set(range(14,23))|set(range(27,37))|set(range(50,59)) or re.search(r'(?i)[yd]',fmt):
                    date_styles.add(index)
        previous_row=0
        for row in sheet.findall('sheetData/row'):
            row_number=int(row.get('r','0'))
            if row_number<=previous_row or row_number>MAX_ROWS+50:
                raise ValueError('statement_import_limit_exceeded')
            previous_row=row_number
            if row.get('hidden') in ('1','true'):
                raise ValueError('hidden_statement_data')
            values=[];previous_col=0
            for cell in row.findall('c'):
                address=re.fullmatch(r'([A-Z]{1,3})(\d+)',cell.get('r',''))
                if not address or int(address[2])!=row_number:
                    raise ValueError('invalid_native_statement')
                column=0
                for letter in address[1]: column=26*column+ord(letter)-64
                if column<=previous_col or column>256:
                    raise ValueError('statement_import_limit_exceeded')
                previous_col=column
                values.extend(['']*(column-len(values)))
                kind=cell.get('t','n');value=_value(cell,'v',optional=True)
                if kind=='s':
                    try: value=strings[int(value)]
                    except (ValueError,IndexError): raise ValueError('invalid_native_statement') from None
                elif kind=='inlineStr':
                    value=''.join(n.text or '' for n in cell.findall('is//t'))
                elif kind=='d':
                    try: value=date.fromisoformat(value[:10]).isoformat()
                    except ValueError: raise ValueError('invalid_transaction_date') from None
                elif kind not in ('n','str'):
                    raise ValueError('unsupported_statement_cell')
                elif value and int(cell.get('s','0')) in date_styles:
                    serial=_decimal(value)
                    if serial<0 or serial>2_958_465 or (not epoch1904 and 60<=serial<61):
                        raise ValueError('invalid_transaction_date')
                    days=int(serial)
                    # Excel's fictional 1900-02-29 must never shift real dates.
                    origin=date(1904,1,1) if epoch1904 else date(1899,12,31)
                    value=(origin+timedelta(days=days if epoch1904 or days<60 else days-1)).isoformat()
                elif kind=='n' and value:
                    # OOXML permits exponent notation. Expand the exact Decimal
                    # rather than sending 1.23E+3 or a binary float to CSV.
                    number=Decimal(value)
                    if not number.is_finite() or abs(number.adjusted())>20:
                        raise ValueError('invalid_transaction_amount')
                    value=format(number,'f')
                if len(value)>16000:
                    raise ValueError('statement_import_limit_exceeded')
                values[column-1]=value
            if any(values): yield values
    except (zipfile.BadZipFile,KeyError,ET.ParseError,InvalidOperation,OverflowError):
        raise ValueError('invalid_native_statement') from None
    finally:
        if 'archive' in locals(): archive.close()


def _xls_rows(data):
    # xlrd does not execute VBA/formulas; it returns stored cell values.
    # Reject every BIFF FORMULA record before using those cached results.
    import struct
    import xlrd
    try:
        workbook=xlrd.open_workbook(file_contents=data, on_demand=True,
                                   formatting_info=True, logfile=io.StringIO())
        stream=workbook.mem
        offset=workbook.base;end=offset+workbook.stream_len
        while offset+4<=end:
            code,length=struct.unpack_from('<HH',stream,offset);offset+=4
            if offset+length>end:
                raise ValueError('invalid_native_statement')
            if code in (0x0006,0x0206,0x0406,0x002F):
                raise ValueError('statement_formulas_not_supported')
            offset+=length
        if workbook.nsheets!=1:
            raise ValueError('multiple_statement_sheets')
        sheet=workbook.sheet_by_index(0)
        if any(col.hidden for col in sheet.colinfo_map.values()):
            raise ValueError('hidden_statement_data')
        if sheet.visibility or sheet.nrows>MAX_ROWS+50 or sheet.ncols>256:
            raise ValueError('statement_import_limit_exceeded')
        for index in range(sheet.nrows):
            if sheet.rowinfo_map.get(index) and sheet.rowinfo_map[index].hidden:
                raise ValueError('hidden_statement_data')
            values=[]
            for cell in sheet.row(index):
                if cell.ctype in (xlrd.XL_CELL_EMPTY,xlrd.XL_CELL_BLANK): value=''
                elif cell.ctype==xlrd.XL_CELL_DATE:
                    value=xlrd.xldate_as_datetime(cell.value,workbook.datemode).date().isoformat()
                elif cell.ctype==xlrd.XL_CELL_NUMBER:
                    value=str(cell.value).removesuffix('.0')
                elif cell.ctype==xlrd.XL_CELL_TEXT: value=cell.value
                else: raise ValueError('unsupported_statement_cell')
                if len(value)>16000: raise ValueError('statement_import_limit_exceeded')
                values.append(value)
            if any(values): yield values
    except (xlrd.XLRDError,struct.error,OverflowError):
        raise ValueError('invalid_native_statement') from None
    finally:
        if 'workbook' in locals(): workbook.release_resources()


def parse_native_statement(data, filename, mime):
    extension=filename.rsplit('.',1)[-1].lower()
    if extension not in NATIVE_MIMES or mime!=NATIVE_MIMES[extension]:
        raise ValueError('unsupported_file_type')
    if not data or len(data)>MAX_BYTES:
        raise ValueError('file_size_limit_exceeded')
    if extension in ('ofx','qfx'): return parse_ofx(data)
    if extension=='xml': return parse_camt(data)
    if extension in ('mt940','sta'): return parse_mt940(data)
    if extension=='xlsx':
        if not data.startswith(b'PK\x03\x04'): raise ValueError('invalid_workbook_signature')
        rows=_sheet_csv(_xlsx_rows(data))
    else:
        if not data.startswith(b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1'): raise ValueError('invalid_workbook_signature')
        rows=_sheet_csv(_xls_rows(data))
    return _finish(rows,extension)

