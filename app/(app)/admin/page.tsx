import Link from 'next/link';
import {notFound} from 'next/navigation';
import PageHeader from '@/app/components/PageHeader';
import {formatDateTime} from '@/lib/display-date';
import {createClient} from '@/lib/supabase/server';
import {createServiceAdmin, serviceAdminConfigured} from '@/lib/supabase/service-admin';
import AdminGrantPlan from './AdminGrantPlan';
import AdminQuotaReset, {type LastQuotaReset} from './AdminQuotaReset';
import AdminWorkspaceStyles from './AdminWorkspace.module.css';
import RazorpayActivation from './RazorpayActivation';
import SupportInbox from './SupportInbox';

const PLATFORM_ADMIN_USER_ID = '9b49101c-ec61-4f40-ace2-601c1342130b';

type AuditLogEntry = {
  id: number;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

function parseLastReset(row: AuditLogEntry | null | undefined): LastQuotaReset | null {
  if (!row) return null;
  const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
  const periodStart = typeof meta.period_start === 'string' ? meta.period_start : null;
  const resetCount = typeof meta.reset_rows_count === 'number' && Number.isSafeInteger(meta.reset_rows_count)
    ? meta.reset_rows_count
    : null;
  return {
    createdAt: row.created_at,
    periodStart,
    resetCount,
  };
}

export default async function Admin() {
  const supabase = await createClient();
  const {data: {user}} = await supabase.auth.getUser();
  if (!user || user.id !== PLATFORM_ADMIN_USER_ID) notFound();

  const {data: adminAllowed, error: adminError} = await supabase.rpc('is_admin');
  if (adminError || adminAllowed !== true) notFound();

  if (!serviceAdminConfigured()) notFound();
  const admin = createServiceAdmin(AbortSignal.timeout(15000));

  const now = new Date();
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);

  const [
    profilesRes,
    personalWsRes,
    caWsRes,
    activeUsageRes,
    openTicketsRes,
    requestsRes,
    auditLogsRes,
    lastResetRes,
  ] = await Promise.all([
    admin.from('profiles').select('id', {count: 'exact', head: true}),
    admin.from('workspaces').select('id', {count: 'exact', head: true}).eq('workspace_type', 'personal'),
    admin.from('workspaces').select('id', {count: 'exact', head: true}).eq('workspace_type', 'ca'),
    admin.from('document_usage').select('pages').eq('period_start', periodStart).is('quota_reset_at', null),
    admin.from('support_requests').select('id', {count: 'exact', head: true}).in('status', ['open', 'in_progress']),
    admin
      .from('support_requests')
      .select('id,kind,message,status,response,created_at')
      .order('created_at', {ascending: false})
      .limit(100),
    admin
      .from('audit_logs')
      .select('id,action,entity_type,entity_id,metadata,created_at')
      .order('created_at', {ascending: false})
      .limit(5),
    admin
      .from('audit_logs')
      .select('id,action,entity_type,entity_id,metadata,created_at')
      .eq('action', 'admin_monthly_quota_reset')
      .order('created_at', {ascending: false})
      .limit(1)
      .maybeSingle(),
  ]);

  const validCount = (res: {error: unknown; count: number | null}) =>
    res.error || res.count === null || !Number.isSafeInteger(res.count) || res.count < 0 ? null : res.count;

  const totalUsers = validCount(profilesRes);
  const personalWorkspaces = validCount(personalWsRes);
  const caWorkspaces = validCount(caWsRes);
  const totalWorkspaces =
    personalWorkspaces !== null && caWorkspaces !== null ? personalWorkspaces + caWorkspaces : null;

  const activeCyclePages = activeUsageRes.error || !Array.isArray(activeUsageRes.data)
    ? null
    : activeUsageRes.data.reduce((sum, row) => sum + (typeof row.pages === 'number' ? row.pages : 0), 0);

  const openTickets = validCount(openTicketsRes);
  const auditLogs = (auditLogsRes.error || !Array.isArray(auditLogsRes.data) ? [] : auditLogsRes.data) as AuditLogEntry[];
  const lastReset = parseLastReset(lastResetRes.error ? null : (lastResetRes.data as AuditLogEntry | null));
  const hasCountWarning = [totalUsers, totalWorkspaces, activeCyclePages, openTickets].some((v) => v === null);

  return (
    <main className={`shell dashboard admin-page ${AdminWorkspaceStyles.adminPage}`}>
      <PageHeader iconKey="admin">
        <div>
          <h1>Platform Operations</h1>
          <div className={AdminWorkspaceStyles.headerMeta}>
            <span className="workspace-pill green">Admin Unlimited Active</span>
            <span className="muted">Billing, quota controls, and customer support.</span>
          </div>
        </div>
        <div className={`section-actions ${AdminWorkspaceStyles.pageActions}`}>
          <Link className="capsule" href="/admin/coverage">
            Format coverage
          </Link>
          <Link className="capsule" href="/admin/diagnostics">
            Diagnostics
          </Link>
        </div>
      </PageHeader>

      {hasCountWarning && (
        <p className={`status warn ${AdminWorkspaceStyles.countWarning}`} role="alert">
          Some platform KPI counts are unavailable. Refresh to retry.
        </p>
      )}

      <section aria-label="Platform KPIs" className={AdminWorkspaceStyles.kpiGrid}>
        <article className={`workspace-card ${AdminWorkspaceStyles.kpiCard}`}>
          <span className={AdminWorkspaceStyles.kpiLabel}>Total Users</span>
          <p className={AdminWorkspaceStyles.kpiValue}>
            {totalUsers === null ? 'Unavailable' : totalUsers.toLocaleString('en-IN')}
          </p>
          <span className={AdminWorkspaceStyles.kpiSub}>Registered profiles</span>
        </article>

        <article className={`workspace-card ${AdminWorkspaceStyles.kpiCard}`}>
          <span className={AdminWorkspaceStyles.kpiLabel}>Workspaces</span>
          <p className={AdminWorkspaceStyles.kpiValue}>
            {totalWorkspaces === null ? 'Unavailable' : totalWorkspaces.toLocaleString('en-IN')}
          </p>
          <span className={AdminWorkspaceStyles.kpiSub}>
            {personalWorkspaces !== null && caWorkspaces !== null
              ? `${personalWorkspaces.toLocaleString('en-IN')} Personal · ${caWorkspaces.toLocaleString('en-IN')} CA`
              : 'Personal & CA'}
          </span>
        </article>

        <article className={`workspace-card ${AdminWorkspaceStyles.kpiCard}`}>
          <span className={AdminWorkspaceStyles.kpiLabel}>Active Cycle Pages</span>
          <p className={AdminWorkspaceStyles.kpiValue}>
            {activeCyclePages === null ? 'Unavailable' : activeCyclePages.toLocaleString('en-IN')}
          </p>
          <span className={AdminWorkspaceStyles.kpiSub}>UTC period {periodStart}</span>
        </article>

        <article className={`workspace-card ${AdminWorkspaceStyles.kpiCard}`}>
          <span className={AdminWorkspaceStyles.kpiLabel}>Open Support Tickets</span>
          <p className={AdminWorkspaceStyles.kpiValue}>
            {openTickets === null ? 'Unavailable' : openTickets.toLocaleString('en-IN')}
          </p>
          <span className={AdminWorkspaceStyles.kpiSub}>Open &amp; in progress</span>
        </article>
      </section>

      <div className={AdminWorkspaceStyles.twoColumnGrid}>
        <div className={AdminWorkspaceStyles.columnStack}>
          <h2 className={AdminWorkspaceStyles.columnHeading}>Billing &amp; Quota Controls</h2>
          <AdminGrantPlan />
          <AdminQuotaReset lastReset={lastReset} />
          <RazorpayActivation />
        </div>

        <div className={AdminWorkspaceStyles.columnStack}>
          <h2 className={AdminWorkspaceStyles.columnHeading}>Support Inbox &amp; Recent Admin Audit Log</h2>
          <SupportInbox items={requestsRes.data || []} loadError={Boolean(requestsRes.error)} />

          <section className="workspace-card" aria-labelledby="admin-audit-log-heading">
            <div className={AdminWorkspaceStyles.sectionHeader}>
              <div className={AdminWorkspaceStyles.sectionHeadingGroup}>
                <p className="eyebrow">Audit trail</p>
                <h2 id="admin-audit-log-heading">Recent Audit Log</h2>
                <p className={AdminWorkspaceStyles.sectionCopy}>
                  Latest 5 recorded administrative and system audit actions.
                </p>
              </div>
              <span className="pill-tag">{auditLogs.length} shown</span>
            </div>

            {auditLogsRes.error ? (
              <p role="alert" className={`status warn ${AdminWorkspaceStyles.feedback}`}>
                Could not load audit log entries.
              </p>
            ) : auditLogs.length === 0 ? (
              <div className={`empty-state ${AdminWorkspaceStyles.emptyStateWrap}`}>
                <h3>No audit entries yet</h3>
                <p className="muted">Administrative actions will appear here once recorded.</p>
              </div>
            ) : (
              <ul className={AdminWorkspaceStyles.auditList}>
                {auditLogs.map((entry) => (
                  <li key={entry.id} className={`workspace-subcard ${AdminWorkspaceStyles.auditRow}`}>
                    <div className={AdminWorkspaceStyles.auditLeft}>
                      <span className="pill-tag">{entry.action}</span>
                      <span className={AdminWorkspaceStyles.auditEntity}>
                        {entry.entity_type || 'system'}
                        {entry.entity_id ? ` · ${entry.entity_id.slice(0, 8)}` : ''}
                      </span>
                    </div>
                    <time dateTime={entry.created_at} className={AdminWorkspaceStyles.auditTime}>
                      {formatDateTime(entry.created_at)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
