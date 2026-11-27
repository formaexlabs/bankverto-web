"""Decode container structure only, leaving every financial decision to AI."""
import csv
import io
from .statement_imports import _text, _xlsx_rows, _xls_rows, MAX_BYTES

GRID_MIMES = ('text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel')

def decode_raw_grid(data, mime):
    if not data or len(data) > MAX_BYTES:
        raise ValueError('file_size_limit_exceeded')
    if mime == 'text/csv':
        raw = _text(data)
        # Detect the transport dialect only. Preserve original record text, including
        # signs, headings and quoted newlines, even when the dialect is unusual.
        stream = io.StringIO(raw, newline='')
        try:
            dialect = csv.Sniffer().sniff(raw[:16384], delimiters=',;\t|')
        except csv.Error:
            dialect = csv.excel
        reader = csv.reader(stream, dialect)
        previous = 0
        records = []
        for _ in reader:
            end = stream.tell()
            records.append(raw[previous:end])
            previous = end
            if len(records) > 100050:
                raise ValueError('statement_import_limit_exceeded')
        if previous != len(raw):
            raise ValueError('invalid_native_statement')
        return {'kind':'csv','records':records}
    if mime == GRID_MIMES[1] and data.startswith(b'PK\x03\x04'):
        return {'kind':'xlsx','records':list(_xlsx_rows(data))}
    if mime == GRID_MIMES[2] and data.startswith(b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1'):
        return {'kind':'xls','records':list(_xls_rows(data))}
    raise ValueError('invalid_native_statement')
