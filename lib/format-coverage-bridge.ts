import 'server-only';
import {createServiceAdmin} from '@/lib/supabase/service-admin';

export type FormatCoverage={
  summary:{
    formats:number;
    observed_statements:number;
    completed_statements:number;
    failed_statements:number;
    success_rate:number|null;
    banks:number;
    engines:number;
    table_families:number;
    last_seen_at:string|null;
    generated_at:string;
  };
  formats:Array<{
    format_id:string;
    bank_code:string|null;
    table_family:string|null;
    engine:string|null;
    observed_statements:number;
    completed_statements:number;
    failed_statements:number;
    success_rate:number|null;
    avg_financial_confidence:number|null;
    last_seen_at:string|null;
  }>;
  recent_window:{
    observations:number;
    status_counts:Record<string,number>;
    failure_codes:Array<{code:string;count:number}>;
    pipelines:Array<{pipeline:string;count:number}>;
  };
  privacy:{
    scope:string;
    contains_document_ids:boolean;
    contains_workspace_ids:boolean;
    contains_account_ids:boolean;
    contains_narration:boolean;
    contains_references:boolean;
    contains_financial_values:boolean;
  };
};


function nonnegativeInteger(value: unknown) {
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= 0 ? count : 0;
}

function rate(completed: number, observed: number) {
  return observed ? Math.round(completed / observed * 10000) / 10000 : null;
}

function increment(counts: Map<string, number>, key: string) {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

function byCount(counts: Map<string, number>) {
  return [...counts].sort((a, b) => b[1] - a[1]);
}

export async function getFormatCoverage(): Promise<FormatCoverage> {
  const db = createServiceAdmin(AbortSignal.timeout(15000));
  const [coverage, observations] = await Promise.all([
    db.from('statement_format_coverage').select('format_hash,bank_code,table_family,engine,observed_statements,completed_statements,failed_statements,last_seen_at,avg_financial_confidence')
      .order('observed_statements', {ascending: false}).limit(500),
    db.from('statement_format_observations').select('status,error_code,pipeline_version,created_at')
      .order('created_at', {ascending: false}).limit(2000),
  ]);
  if (coverage.error || observations.error || !coverage.data || !observations.data) throw new Error('format_coverage_unavailable');

  const formats = coverage.data.map(row => {
    const observed = nonnegativeInteger(row.observed_statements);
    const completed = nonnegativeInteger(row.completed_statements);
    const confidence = row.avg_financial_confidence == null ? null : Number(row.avg_financial_confidence);
    return {
      format_id: String(row.format_hash ?? '').trim().slice(0, 12) || 'unknown',
      bank_code: row.bank_code, table_family: row.table_family, engine: row.engine,
      observed_statements: observed, completed_statements: completed,
      failed_statements: nonnegativeInteger(row.failed_statements), success_rate: rate(completed, observed),
      avg_financial_confidence: confidence !== null && Number.isFinite(confidence) ? Math.round(confidence * 10000) / 10000 : null,
      last_seen_at: row.last_seen_at,
    };
  }).sort((a, b) => b.failed_statements - a.failed_statements ||
    b.observed_statements - a.observed_statements || a.format_id.localeCompare(b.format_id));
  const observed = formats.reduce((sum, row) => sum + row.observed_statements, 0);
  const completed = formats.reduce((sum, row) => sum + row.completed_statements, 0);
  const status = new Map<string, number>(), failures = new Map<string, number>(), pipelines = new Map<string, number>();
  for (const row of observations.data) {
    increment(status, row.status || 'unknown');
    increment(pipelines, row.pipeline_version || 'unknown');
    if (row.status === 'failed') increment(failures, row.error_code || 'unknown');
  }
  const distinct = (key: 'bank_code' | 'engine' | 'table_family') => new Set(formats.map(row => row[key]).filter(Boolean)).size;
  return {
    summary: {
      formats: formats.length, observed_statements: observed, completed_statements: completed,
      failed_statements: formats.reduce((sum, row) => sum + row.failed_statements, 0), success_rate: rate(completed, observed),
      banks: distinct('bank_code'), engines: distinct('engine'), table_families: distinct('table_family'),
      last_seen_at: formats.reduce<string | null>((latest, row) => row.last_seen_at && (!latest || row.last_seen_at > latest) ? row.last_seen_at : latest, null),
      generated_at: new Date().toISOString(),
    },
    formats,
    recent_window: {
      observations: observations.data.length, status_counts: Object.fromEntries(status),
      failure_codes: byCount(failures).slice(0, 20).map(([code, count]) => ({code, count})),
      pipelines: byCount(pipelines).map(([pipeline, count]) => ({pipeline, count})),
    },
    privacy: {
      scope: 'anonymous_structural_telemetry',
      contains_document_ids: false, contains_workspace_ids: false, contains_account_ids: false,
      contains_narration: false, contains_references: false, contains_financial_values: false,
    },
  };
}
