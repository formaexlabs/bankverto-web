import 'server-only';
import {serviceBridgeConfiguration} from '@/lib/billing-readiness';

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

export async function getFormatCoverage():Promise<FormatCoverage>{
  const bridge=serviceBridgeConfiguration();
  if(!bridge)throw new Error('format_coverage_unavailable');
  const response=await fetch(bridge.base+'/v1/internal/format-coverage',{
    headers:bridge.headers,
    redirect:'error',
    cache:'no-store',
    signal:AbortSignal.timeout(15000),
  });
  if(!response.ok)throw new Error('format_coverage_unavailable');
  const payload=await response.json().catch(()=>null) as FormatCoverage|null;
  if(!payload?.summary||!Array.isArray(payload.formats))throw new Error('format_coverage_unavailable');
  return payload;
}
