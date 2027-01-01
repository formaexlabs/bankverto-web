import type { SupabaseClient } from '@supabase/supabase-js';

export type CatalogPlanRow = {
  code: string;
  name: string;
  family: 'personal' | 'ca';
  billing_interval: 'monthly' | 'yearly' | 'custom';
  amount_inr_paise: number | null;
  page_limit: number | null;
  upload_limit: number | null;
  account_limit: number | null;
  client_limit: number | null;
  seat_limit: number | null;
  active: boolean;
  sort_order: number;
  badge: string | null;
  razorpay_plan_id: string | null;
  features: string[];
};

export type CatalogPackRow = {
  code: string;
  name: string;
  pages: number;
  amount_inr_paise: number;
  workspace_type: 'personal' | 'ca';
  active: boolean;
  sort_order: number;
};

export type PaygBalanceSummary = {
  remainingPages: number;
  earliestExpiresAt: string | null;
};

export type PublicBillingCatalog = {
  plans: CatalogPlanRow[];
  packs: CatalogPackRow[];
  error: boolean;
};

function normalizeFeatures(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
}

export function formatInrFromPaise(paise: number | null): string {
  if (paise === null || !Number.isFinite(paise)) return '—';
  if (paise === 0) return '₹0';
  return `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
}

export function formatRatePerPage(amountPaise: number, pages: number): string {
  if (!Number.isFinite(amountPaise) || !Number.isFinite(pages) || pages <= 0) return '';
  const inr = amountPaise / 100 / pages;
  return `₹${inr.toFixed(2)} / page`;
}

export async function loadBillingCatalog(
  supabase: SupabaseClient,
  options?: { family?: 'personal' | 'ca' },
): Promise<PublicBillingCatalog> {
  let planQuery = supabase
    .from('billing_plans')
    .select(
      'code,name,family,billing_interval,amount_inr_paise,page_limit,upload_limit,account_limit,client_limit,seat_limit,active,sort_order,badge,razorpay_plan_id,features',
    )
    .eq('active', true)
    .neq('code', 'ca_enterprise')
    .order('sort_order', { ascending: true });

  let packQuery = supabase
    .from('payg_packs')
    .select('code,name,pages,amount_inr_paise,workspace_type,active,sort_order')
    .eq('active', true)
    .order('sort_order', { ascending: true });

  if (options?.family) {
    planQuery = planQuery.eq('family', options.family);
    packQuery = packQuery.eq('workspace_type', options.family);
  }

  const [plansRes, packsRes] = await Promise.all([planQuery, packQuery]);
  if (plansRes.error || packsRes.error) {
    return { plans: [], packs: [], error: true };
  }

  const plans: CatalogPlanRow[] = (plansRes.data || []).map((row) => ({
    code: String(row.code),
    name: String(row.name),
    family: row.family === 'ca' ? 'ca' : 'personal',
    billing_interval: row.billing_interval === 'yearly' ? 'yearly' : row.billing_interval === 'custom' ? 'custom' : 'monthly',
    amount_inr_paise: typeof row.amount_inr_paise === 'number' ? row.amount_inr_paise : null,
    page_limit: typeof row.page_limit === 'number' ? row.page_limit : null,
    upload_limit: typeof row.upload_limit === 'number' ? row.upload_limit : null,
    account_limit: typeof row.account_limit === 'number' ? row.account_limit : null,
    client_limit: typeof row.client_limit === 'number' ? row.client_limit : null,
    seat_limit: typeof row.seat_limit === 'number' ? row.seat_limit : null,
    active: Boolean(row.active),
    sort_order: typeof row.sort_order === 'number' ? row.sort_order : 0,
    badge: typeof row.badge === 'string' ? row.badge : null,
    razorpay_plan_id: typeof row.razorpay_plan_id === 'string' && row.razorpay_plan_id.trim() ? row.razorpay_plan_id : null,
    features: normalizeFeatures(row.features),
  }));

  const packs: CatalogPackRow[] = (packsRes.data || []).map((row) => ({
    code: String(row.code),
    name: String(row.name),
    pages: Number(row.pages),
    amount_inr_paise: Number(row.amount_inr_paise),
    workspace_type: row.workspace_type === 'personal' ? 'personal' : 'ca',
    active: Boolean(row.active),
    sort_order: typeof row.sort_order === 'number' ? row.sort_order : 0,
  }));

  return { plans, packs, error: false };
}

export async function loadPaygBalance(
  supabase: SupabaseClient,
  workspaceId: string | null | undefined,
): Promise<PaygBalanceSummary> {
  if (!workspaceId) return { remainingPages: 0, earliestExpiresAt: null };
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('payg_credit_ledger')
    .select('remaining_pages,expires_at')
    .eq('workspace_id', workspaceId)
    .gt('pages_delta', 0)
    .gt('remaining_pages', 0)
    .gt('expires_at', nowIso)
    .order('expires_at', { ascending: true });

  if (error || !data?.length) return { remainingPages: 0, earliestExpiresAt: null };
  let remainingPages = 0;
  let earliestExpiresAt: string | null = null;
  for (const row of data) {
    const pages = Number(row.remaining_pages ?? 0);
    if (pages > 0) {
      remainingPages += pages;
      if (!earliestExpiresAt && typeof row.expires_at === 'string') {
        earliestExpiresAt = row.expires_at;
      }
    }
  }
  return { remainingPages, earliestExpiresAt };
}

export function planFeatureHighlights(plan: CatalogPlanRow): string[] {
  const baseCode = plan.code.replace(/_annual$/, '');
  const bullets: string[] = [];

  if (plan.family === 'personal') {
    if (plan.page_limit !== null) bullets.push(`${plan.page_limit.toLocaleString('en-IN')} pages / month`);
    if (plan.upload_limit !== null) bullets.push(`${plan.upload_limit.toLocaleString('en-IN')} uploads / month`);
    if (plan.account_limit !== null) {
      bullets.push(plan.account_limit === 1 ? '1 bank account tracked' : `Up to ${plan.account_limit} bank accounts`);
    }
    if (baseCode === 'personal_free') {
      bullets.push('View top 3 detected subscriptions');
      bullets.push('Clean CSV export');
    } else if (baseCode === 'personal_plus') {
      bullets.push('Unlimited subscriptions, stop tracking & cancel guides');
      bullets.push('CSV + Formatted Excel (.xlsx)');
    } else {
      bullets.push('Cash-flow reports, JSON & scheduled exports');
      bullets.push('CSV + Formatted Excel (.xlsx)');
    }
    return bullets;
  }

  if (plan.client_limit !== null) {
    bullets.push(
      plan.client_limit === 1
        ? '1 active client'
        : `Up to ${plan.client_limit.toLocaleString('en-IN')} active clients`,
    );
  }
  if (plan.page_limit !== null) bullets.push(`${plan.page_limit.toLocaleString('en-IN')} pages / month`);
  if (plan.upload_limit !== null) bullets.push(`${plan.upload_limit.toLocaleString('en-IN')} uploads / month`);

  if (baseCode === 'ca_free') {
    bullets.push('Basic review, provenance & reconciliation');
    bullets.push('Clean CSV export');
  } else if (baseCode === 'ca_solo') {
    bullets.push('Multi-bank registry & Tally CoA validation');
    bullets.push('TallyPrime XML, Excel & JSON exports + narration rules');
  } else if (baseCode === 'ca_practice') {
    bullets.push('Split vouchers & Cross-bank Contra auto-pairing');
    bullets.push('Client Suspense Excel query round-trip & priority processing');
  } else {
    bullets.push('Firm review sign-off / locking & staff/partner roles');
    bullets.push('Scheduled exports & highest-priority processing');
    bullets.push('Need >200 clients? Contact us');
  }
  return bullets;
}
