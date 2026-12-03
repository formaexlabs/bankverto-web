import {fyCoverage,fyLabel,monthsToChase,whatsappReminderLink,type StatementPeriod} from '../../lib/ca-fy-coverage';

const FILL={covered:'#524ae9',partial:'#f2ef89',missing:'transparent'} as const;

/** 12-month Apr–Mar continuity strip for one bank account. Server-renderable, no motion dependency. */
export default function CoverageStrip({fyStartYear,periods,clientName,phone,today=new Date()}:{fyStartYear:number;periods:StatementPeriod[];clientName:string;phone?:string;today?:Date}){
  const coverage=fyCoverage(fyStartYear,periods);
  const chase=monthsToChase(coverage,today);
  return <section aria-label={`Statement coverage for FY ${fyLabel(fyStartYear)}`}>
    <ol style={{display:'grid',gridTemplateColumns:'repeat(12,1fr)',gap:4,listStyle:'none',margin:0,padding:0}}>
      {coverage.map(m=><li key={m.key} title={`${m.label}: ${m.state}`} style={{border:'1.5px dotted #070607',borderRadius:800,padding:'6px 0',textAlign:'center',fontSize:13,fontWeight:600,background:FILL[m.state],color:m.state==='covered'?'#f7f6f2':'#070607'}}>
        {m.label}<span className="bv2-sr-only"> {m.state}</span>
      </li>)}
    </ol>
    {chase.length>0&&<p style={{marginTop:12}}>Missing: {chase.map(m=>m.label).join(', ')}. <a href={whatsappReminderLink(clientName,chase,phone)} rel="noopener noreferrer" target="_blank">Remind on WhatsApp</a></p>}
  </section>;
}
