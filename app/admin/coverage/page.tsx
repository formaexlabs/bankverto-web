import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {getFormatCoverage} from '@/lib/format-coverage-bridge';
import AccessPanel from '../../components/AccessPanel';
import AppNav from '../../components/AppNav';

function percent(value:number|null){return value==null?'—':Math.round(value*1000)/10+'%'}
function dateTime(value:string|null){if(!value)return '—';const d=new Date(value);return Number.isNaN(d.valueOf())?'—':d.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}
function label(value:string|null){return value?value.replace(/_/g,' '):'Unknown'}

export default async function FormatCoveragePage(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;
 const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).single();
 if(profile?.role!=='admin')return <main className='shell dashboard'><AppNav/><PageHeader><h1>Format coverage</h1></PageHeader><AccessPanel title='Admin access required' description='Statement-format coverage is restricted to administrators.'/></main>;

 let coverage:Awaited<ReturnType<typeof getFormatCoverage>>|null=null;
 let unavailable=false;
 try{coverage=await getFormatCoverage()}catch{unavailable=true}

 return <main className='shell dashboard coverage-dashboard'><AppNav admin/>
  <PageHeader><div><span className='eyebrow'>Extraction operations</span><h1>Format coverage</h1><p className='muted'>Anonymous structural coverage across observed statement layouts. No statement contents are shown here.</p></div><Link className='btn' href='/admin'>Back to admin</Link></PageHeader>
  {unavailable||!coverage?<section className='card unavailable-card'><h2>Coverage data unavailable</h2><p className='muted'>The processing coverage bridge is not available in this deployment. Existing statement processing is unaffected.</p></section>:<>
   <section className='grid grid3'>
    <div className='card'><div className='eyebrow'>Observed formats</div><div className='metric'>{coverage.summary.formats}</div><p className='muted'>{coverage.summary.banks} identified bank codes · {coverage.summary.table_families} layout families</p></div>
    <div className='card'><div className='eyebrow'>Observed statements</div><div className='metric'>{coverage.summary.observed_statements}</div><p className='muted'>{coverage.summary.completed_statements} completed · {coverage.summary.failed_statements} failed</p></div>
    <div className='card'><div className='eyebrow'>Structural success</div><div className='metric'>{percent(coverage.summary.success_rate)}</div><p className='muted'>Latest observation {dateTime(coverage.summary.last_seen_at)}</p></div>
   </section>

   <section className='card coverage-ops-card'><div className='section-head'><div><h2>Recent operational signals</h2><p className='muted'>Bounded to the latest {coverage.recent_window.observations} anonymous observations.</p></div></div>
    <div className='coverage-signal-grid'><div><h3>Failure codes</h3>{coverage.recent_window.failure_codes.length?<ul>{coverage.recent_window.failure_codes.map(item=><li key={item.code}><code>{item.code}</code><strong>{item.count}</strong></li>)}</ul>:<p className='muted'>No failures in the current window.</p>}</div>
    <div><h3>Pipeline mix</h3>{coverage.recent_window.pipelines.length?<ul>{coverage.recent_window.pipelines.map(item=><li key={item.pipeline}><code>{item.pipeline}</code><strong>{item.count}</strong></li>)}</ul>:<p className='muted'>No observations yet.</p>}</div></div>
   </section>

   <section className='card'><div className='section-head'><div><h2>Format matrix</h2><p className='muted'>Prioritize high-volume formats with failures or weaker financial evidence.</p></div></div>
    {coverage.formats.length===0?<div className='empty-state'><h3>No structural observations yet</h3><p className='muted'>Coverage will populate after supported statement processing records anonymous format observations.</p></div>:<TableFrame label="Statement coverage" className='table-wrap'><table className='mobile-card-table coverage-table'><thead><tr><th scope='col'>Format</th><th scope='col'>Bank</th><th scope='col'>Layout</th><th scope='col'>Engine</th><th scope='col'>Observed</th><th scope='col'>Success</th><th scope='col'>Financial evidence</th><th scope='col'>Last seen</th></tr></thead><tbody>{coverage.formats.map(item=><tr key={item.format_id+'|'+(item.engine||'')}>
      <td data-label='Format'><code>{item.format_id}</code></td><td data-label='Bank'>{item.bank_code||'Unknown'}</td><td data-label='Layout'>{label(item.table_family)}</td><td data-label='Engine'>{item.engine||'Unknown'}</td><td data-label='Observed'>{item.observed_statements}<span className='coverage-failure-count'>{item.failed_statements?item.failed_statements+' failed':''}</span></td><td data-label='Success'>{percent(item.success_rate)}</td><td data-label='Financial evidence'>{percent(item.avg_financial_confidence)}</td><td data-label='Last seen'>{dateTime(item.last_seen_at)}</td>
     </tr>)}</tbody></table></TableFrame>}
   </section>

   <section className='card coverage-privacy'><h2>Telemetry boundary</h2><p>Coverage is limited to structural format metadata and quality outcomes. It does not contain document IDs, workspace IDs, account IDs, narration, bank references, or financial values.</p><p className='muted'>Direct access to the underlying telemetry table and view remains revoked from anonymous and authenticated users; this page reads aggregates through the server-only processing bridge.</p></section>
  </>}
 </main>;
}

