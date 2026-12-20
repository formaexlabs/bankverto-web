import {invoiceAgingStatus,localCalendarDay} from '@/lib/ca-invoice-aging';

export const INVOICE_PAGE_SIZE = 50;
export const INVOICE_STATUS_FILTERS = ['all', 'matched', 'overdue', 'due_soon', 'unmatched'] as const;
export type InvoiceStatusFilter = typeof INVOICE_STATUS_FILTERS[number];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;

export type InvoiceRegisterFilters = {
  clientId: string | null; status: InvoiceStatusFilter; from: string | null; to: string | null;
  counterparty: string | null; page: number; today: string;
};

/** Validates every list filter. Returns an error message instead of silently dropping bad input. */
export function parseInvoiceRegisterFilters(params: URLSearchParams, now = new Date()): InvoiceRegisterFilters | {error: string} {
  const clientId = params.get('clientId');
  if (clientId && !UUID.test(clientId)) return {error: 'Invalid client.'};
  const status = (params.get('status') || 'all') as InvoiceStatusFilter;
  if (!INVOICE_STATUS_FILTERS.includes(status)) return {error: 'Invalid status.'};
  const day = (name: string) => {
    const value = params.get(name);
    return value === null || value === '' ? null : DAY.test(value) && !Number.isNaN(Date.parse(value + 'T00:00:00Z')) ? value : undefined;
  };
  const from = day('from'), to = day('to'), today = day('today');
  if (from === undefined || to === undefined || today === undefined) return {error: 'Dates must use YYYY-MM-DD.'};
  if (from && to && from > to) return {error: 'The start date must not be after the end date.'};
  const counterparty = (params.get('counterparty') || '').trim();
  if (counterparty.length > 120) return {error: 'Search text is too long.'};
  const pageParam = params.get('page');
  if (pageParam !== null && !/^[1-9][0-9]{0,3}$/.test(pageParam)) return {error: 'Invalid page.'};
  return {clientId: clientId || null, status, from, to, counterparty: counterparty || null, page: pageParam ? Number(pageParam) : 1, today: today || localCalendarDay(now)};
}

type LegacyInvoice = {id: string; client_id: string; invoice_number: string; counterparty: string; invoice_date: string; due_date: string | null; outstanding_amount: string; currency?: string; direction?: string; amount?: string};
type LegacySnapshot = {invoices: LegacyInvoice[]; matches: Array<{invoice_id: string}>};

/** Used only until the paging migration is applied: filters and summarises the legacy snapshot in memory. */
export function legacyRegisterPage(snapshot: LegacySnapshot, f: InvoiceRegisterFilters) {
  const settled = new Set(snapshot.invoices.filter(i => Number(i.outstanding_amount) === 0).map(i => i.id));
  const withStatus = snapshot.invoices.map(i => ({...i, aging_status: invoiceAgingStatus(i, settled, f.today)}));
  const needle = f.counterparty?.toLowerCase() ?? null;
  const scoped = withStatus.filter(i =>
    (!f.from || i.invoice_date >= f.from) && (!f.to || i.invoice_date <= f.to) &&
    (!needle || i.counterparty.toLowerCase().includes(needle) || i.invoice_number.toLowerCase().includes(needle)));
  const count = (s: string) => scoped.filter(i => i.aging_status === s).length;
  const filtered = f.status === 'all' ? scoped : scoped.filter(i => i.aging_status === f.status);
  const offset = (f.page - 1) * INVOICE_PAGE_SIZE;
  const invoices = filtered.slice(offset, offset + INVOICE_PAGE_SIZE);
  const ids = new Set(invoices.map(i => i.id));
  return {
    invoices, matches: snapshot.matches.filter(m => ids.has(m.invoice_id)), total: filtered.length, offset, page_size: INVOICE_PAGE_SIZE,
    summary: {registered: scoped.length, matched: count('matched'), overdue: count('overdue'), due_soon: count('due_soon'), unmatched: count('unmatched'), outstanding: []},
  };
}
