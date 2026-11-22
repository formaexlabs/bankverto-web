-- Only classify explicit transaction purposes. Payment rails and counterparties alone
-- cannot tell us whether a payment was for rent, a purchase, or a transfer.
create function public.statement_narration_category(p_narration text, p_direction text)
returns uuid
language sql
stable
set search_path = ''
as $$
  with evidence as (
    select lower(btrim(regexp_replace(split_part(coalesce(p_narration, ''), E'\n', 1),
      '[[:space:]_/-]+', ' ', 'g'))) as narration
  ), cues(flow, pattern, name, kind) as (
    values
      ('credit', '^(refund (received|credited)|card refund|pos refund|payment reversal|tax refund|gst refund)\y', 'Refunds & Reversals', 'transfer'),
      ('credit', '^(salary|payroll|wages) (credit(ed)?|payment|received)\y|^ach credit (payroll|salary|wages)\y', 'Income', 'income'),
      ('credit', '^(interest (paid|credit(ed)?|earned)|credit interest|dividend (credit(ed)?|payment))\y', 'Income', 'income'),
      ('debit', '^(bank (fees?|charges?)|account maintenance fees?|overdraft fees?|wire fees?|interest charged)\y', 'Fees & Charges', 'expense'),
      ('debit', '^(atm|cash) (withdrawal|withdrawn|wdl)\y', 'Cash & ATM', 'expense'),
      ('debit', '^(income tax|gst|vat|property tax) (payment|challan)\y', 'Taxes & Government', 'expense'),
      ('debit', '^(electricity|water|gas|broadband|internet|utility) bill (payment|paid)\y', 'Utilities', 'expense'),
      ('debit', '^(rent payment|rent paid|housing society maintenance)\y', 'Housing', 'expense'),
      ('debit', '^(grocery purchase|groceries payment)\y', 'Groceries', 'expense'),
      ('debit', '^(restaurant payment|food delivery payment)\y', 'Food & Dining', 'expense'),
      ('debit', '^(pharmacy purchase|diagnostic test payment|hospital bill payment)\y', 'Healthcare', 'expense'),
      ('debit', '^(tuition fees? (payment|paid)|school fees? (payment|paid))\y', 'Education', 'expense'),
      ('debit', '^(insurance premium (payment|paid))\y', 'Insurance', 'expense'),
      ('debit', '^(fuel purchase|parking fee paid|public transport pass payment)\y', 'Transport', 'expense'),
      ('debit', '^(subscription (fee|renewal) (payment|paid)|subscription payment)\y', 'Subscriptions', 'expense'),
      ('debit', '^(mutual fund|investment) purchase\y', 'Investments', 'transfer'),
      ('credit', '^(mutual fund|investment) redemption\y', 'Investments', 'transfer')
  )
  select c.id
  from evidence e
  join cues on cues.flow = p_direction and e.narration ~ cues.pattern
  join public.categories c on c.workspace_id is null and c.name = cues.name and c.kind::text = cues.kind
  where e.narration !~ '\m(failed|pending|cancelled|canceled|rejected|requested|declined)\M'
    and (cues.name = 'Refunds & Reversals' or
      e.narration !~ '\m(refund(ed)?|reversal|reversed|chargeback|return(ed)?)\M')
  order by c.id
  limit 1;
$$;

create function public.suggest_statement_narration_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.processing_version in ('bankverto-groq-v1', 'bankverto-cloudflare-v2', 'bankverto-cloudflare-v1', 'bankverto-native-v1')
     and new.category_id is null and new.category_source is null
     and new.review_required and new.category_review_required then
    new.category_id := public.statement_narration_category(
      coalesce(nullif(btrim(new.merchant_raw), ''), new.description), new.direction::text);
    if new.category_id is not null then
      new.category_source := 'deterministic_event';
      new.category_rationale := 'Suggested from the bank narration';
    end if;
  end if;
  return new;
end;
$$;

-- Run before the existing transaction_category_scope validation trigger.
create trigger statement_narration_category_on_import
before insert on public.transactions
for each row execute function public.suggest_statement_narration_category();

revoke all on function public.statement_narration_category(text, text) from public, anon, authenticated;
revoke all on function public.suggest_statement_narration_category() from public, anon, authenticated;
grant execute on function public.statement_narration_category(text, text) to service_role;

-- Existing model statements can gain suggestions without being reprocessed.
-- Open review only. Signed-off statements and closed review periods retain their state.
with suggestions as materialized (
  select t.id, public.statement_narration_category(
    coalesce(nullif(btrim(t.merchant_raw), ''), t.description), t.direction::text) as category_id
  from public.transactions t
  join public.documents d on d.id = t.document_id and d.workspace_id = t.workspace_id
  where t.processing_version in ('bankverto-groq-v1', 'bankverto-cloudflare-v2', 'bankverto-cloudflare-v1', 'bankverto-native-v1')
    and d.status = 'completed'
    and pg_try_advisory_xact_lock(hashtextextended(d.workspace_id::text, 915))
    and t.category_id is null and t.category_source is null
    and t.review_required and t.category_review_required
    and not exists (
      select 1 from public.document_review_signoffs s
      where s.document_id = d.id and s.reopened_at is null
    )
    and not exists (
      select 1 from public.review_periods p
      where p.workspace_id = d.workspace_id and p.reopened_at is null
        and t.transaction_date between p.period_start and p.period_end
        and (p.financial_account_id = d.financial_account_id or exists (
          select 1 from public.client_documents cd where cd.document_id = d.id and cd.client_id = p.client_id
        ))
    )
)
update public.transactions t
set category_id = s.category_id, category_source = 'deterministic_event',
    category_rationale = 'Suggested from the bank narration'
from suggestions s
where t.id = s.id and s.category_id is not null
  and t.category_id is null and t.category_source is null
  and t.review_required and t.category_review_required;
