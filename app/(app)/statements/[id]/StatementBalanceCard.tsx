import {formatCurrencyDecimal} from '@/lib/decimal-format';
import type {calculatedStatementBalances} from '@/lib/statement-evidence';
import InspectMismatchCropButton from './InspectMismatchCropButton';

const labels:Record<string,string>={
  matched:'Matches extracted transactions',
  mismatch:'Does not match — review statement',
  ambiguous:'Multiple or unclear source balances',
  unverifiable:'Not enough evidence to verify',
  unavailable:'Not available from source or recorded balance evidence',
};
type Calculated=ReturnType<typeof calculatedStatementBalances>;
const calculatedLabels={
  full_running_balance:'Calculated from the complete recorded running-balance chain',
  partial_running_balance:'Calculated from consistent available running balances and all transactions',
  single_running_balance:'Calculated from one recorded running balance and all transactions',
  statement_endpoint:'Calculated from the other statement balance and all transactions',
};

/** Shared by Personal Finance and CA statement detail; no provider requests. */
export default function StatementBalanceCard({
  evidence,
  calculated,
  advisory,
  mismatchRescue,
  statementCurrency,
}: {
  evidence: Record<string, any>;
  calculated: Calculated;
  advisory: string;
  mismatchRescue?: {
    transactionId: string;
    sequence: number | null;
    page: number | null;
    delta: string;
    currency: string;
  } | null;
  statementCurrency?: string | null;
}) {
  const resolvedCurrency=(evidence.currency&&evidence.currency!=='XXX')?String(evidence.currency):(statementCurrency&&statementCurrency!=='XXX'?statementCurrency:'XXX');
  const aiRead=evidence.verification==='model_extracted';
  // Model-interpreted endpoints are displayed directly, never replaced by a
  // deterministic calculation or upgraded to a reconciliation claim.
  const availableCalculation=aiRead?null:calculated;
  const explanation=aiRead
    ? 'AI read the available statement balance evidence. Compare the amounts with your original document; missing values were not established by AI.'
    : evidence.balance_verification_method==='statement_totals'
      ? 'The statement totals reconcile with the opening and closing balances.'
      : 'Printed balances are shown when available. Missing balances may be calculated from recorded balance evidence and all transactions; calculated figures are labeled separately.';
  return <section className="card statement-balances" aria-label="Statement balance checks">
    <h2>Statement balance checks</h2><p className="muted">{explanation}</p>
    {!aiRead&&advisory&&<p className="field-hint" role="note">{advisory}</p>}
    <div className="balance-check-grid">{(['opening','closing'] as const).map(kind=>{
      const source=evidence[kind+'_balance_source'];
      const storedCheck=evidence[kind+'_balance_check']??evidence[kind+'_check'];
      const check=storedCheck==='unverifiable'&&availableCalculation&&['full_running_balance','partial_running_balance'].includes(availableCalculation.basis)?'matched':storedCheck;
      const value=evidence[kind+'_balance'];
      const derived=value==null?availableCalculation:null;
      const detail=derived?calculatedLabels[derived.basis]+'; not independently verified'
        :source==='verified_ledger'?(kind==='opening'?'Verified from first running balance + first transaction':'Verified from final running balance and full ledger chain')
        :source==='native_statement_label'?'Read from the native statement'
        :source==='statement_summary_model'?'Interpreted by AI from statement balance evidence; confirm against the source'
        :source==='statement_label_model'?'Read by AI from the statement'
        :value!=null?'Stored balance; source verification status unavailable':'No usable balance evidence recorded';
      return <div key={kind}>
        <h3>{kind==='opening'?'Opening balance':'Closing balance'}</h3>
        <strong>{value!=null?formatCurrencyDecimal(value,resolvedCurrency):derived?formatCurrencyDecimal(derived[kind],derived.currency&&derived.currency!=='XXX'?derived.currency:resolvedCurrency):'Not available'}</strong>
        <p className="muted">{detail}{!derived&&!(aiRead&&check==='unverifiable')&&labels[check]&&<> · {labels[check]}</>}</p>
      </div>;
    })}</div>
    {evidence.net_change_check&&evidence.net_change_check!=='unavailable'&&<p className="muted">Opening balance + credits − debits = closing balance: {evidence.net_change_check==='matched'?'matched':'does not match — review recommended; conversion is complete'}</p>}
    {mismatchRescue && (
      <div
        role="region"
        aria-label="Guided balance discrepancy rescue"
        style={{
          marginTop: 12,
          padding: 12,
          borderRadius: 12,
          border: '1px solid rgba(252, 80, 0, 0.3)',
          background: 'rgba(252, 80, 0, 0.04)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{display: 'flex', flexDirection: 'column', gap: 2}}>
          <strong style={{fontSize: 14, color: 'var(--color-ink, #28231f)'}}>
            Running balance diverges at {mismatchRescue.sequence ? `Row #${mismatchRescue.sequence}` : 'a transaction row'}
            {mismatchRescue.page ? ` (Page ${mismatchRescue.page})` : ''}
          </strong>
          <span className="muted" style={{fontSize: 13}}>
            Delta: {mismatchRescue.currency !== 'XXX' ? `${mismatchRescue.currency} ` : ''}{mismatchRescue.delta}. Inspect the cropped source row to verify and fix any misread digit.
          </span>
        </div>
        <InspectMismatchCropButton transactionId={mismatchRescue.transactionId} />
      </div>
    )}
  </section>;
}
