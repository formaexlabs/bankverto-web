-- Evidence-led suggestions across Personal Finance and CA. Preserve manually assigned
-- categories, source narration, and signed-off/closed accounting periods.
-- Merchant identity is only a *suggestion* of purpose, never a confirmed expense.
create or replace function public.statement_merchant_category(p_narration text, p_direction text)
returns uuid language sql stable set search_path = ''
as $function$
  with evidence as (
    select lower(btrim(split_part(coalesce(p_narration,''), E'\n', 1))) as raw
  ), candidates as (
    select raw,
      btrim(regexp_replace(raw, '[[:space:]_/-]+', ' ', 'g')) as normalized,
      case when raw ~ '^(upi|bhim)[/|:]'
        -- Bank-agnostic UPI fields: reference, optional DR/CR, then printed merchant.
        -- This is only an evidence candidate; a known merchant still must match below.
        then btrim(regexp_replace(raw,
          '^(upi|bhim)[/|:]+([0-9]{10,18}[/|:]+)?((dr|cr)[/|:]+)?', '', 'i'))
        else null end as upi_merchant
    from evidence
  ), cues(priority, pattern, category, kind) as (
    values
      (1, '^(prcr |pos |ecom |card purchase )?(zepto|blinkit|bigbasket|instamart)( marketplace)?\y', 'Groceries', 'expense'),
      (2, '^(prcr |pos |ecom |card purchase )?swiggy instamart\y', 'Groceries', 'expense'),
      (3, '^(prcr |pos |ecom |card purchase )?(swiggy (?:food|restaurant)|zomato(?: (?:food|restaurant))?)\y', 'Food & Dining', 'expense'),
      (3, '^(prcr |pos |ecom |card purchase )?(netflix|spotify|youtube premium|hotstar)\y', 'Subscriptions', 'expense'),
      (4, '^(prcr |pos |ecom |card purchase )?(uber trip|uber ride|ola cabs|uber taxi)\y', 'Transport', 'expense'),
      (5, '^(prcr |pos |ecom |card purchase )?(grocery store|supermarket|grocery shopping)\y', 'Groceries', 'expense'),
      (6, '^(prcr |pos |ecom |card purchase )?(restaurant|cafe|food delivery)\y', 'Food & Dining', 'expense'),
      (7, '^(prcr |pos |ecom |card purchase )?(flight booking|hotel booking|airline ticket)\y', 'Travel', 'expense'),
      (8, '^(prcr |pos |ecom |card purchase )?(online shopping|retail purchase|ecommerce purchase)\y', 'Shopping', 'expense'),
      (9, '^(prcr |pos |ecom |card purchase )?(mobile recharge|prepaid mobile recharge)\y', 'Utilities', 'expense')
  )
  select c.id from candidates e
  join cues on (e.normalized ~ cues.pattern or e.upi_merchant ~ cues.pattern)
  join public.categories c on c.workspace_id is null
    and c.name=cues.category and c.kind::text=cues.kind
  where p_direction='debit'
    and e.raw !~ '\m(refund(ed)?|reversal|reversed|chargeback|return(ed)?|failed|pending|cancelled|canceled|rejected|requested|declined)\M'
  order by cues.priority, c.id limit 1;
$function$;

-- The existing insert trigger calls this function; broaden it to every new
-- unclassified statement row. Do not overwrite incoming/manual/AI decisions.
create or replace function public.suggest_statement_narration_category()
returns trigger language plpgsql set search_path = ''
as $function$
declare
  suggested uuid;
  evidence text;
  source text;
begin
  if new.processing_version in ('bankverto-groq-v1','bankverto-cloudflare-v2','bankverto-cloudflare-v1','bankverto-native-v1','bankverto-standalone-v1')
     and new.category_id is null and new.category_source is null then
    evidence := coalesce(nullif(btrim(new.merchant_raw),''),new.description);
    suggested := public.statement_narration_category(evidence,new.direction::text);
    if suggested is not null then
      source := 'deterministic_event';
    else
      suggested := public.statement_merchant_category(evidence,new.direction::text);
      source := 'deterministic_merchant';
    end if;
    if suggested is not null then
      new.category_id := suggested;
      new.category_source := source;
      -- No numeric confidence until measured against a labeled validation corpus.
      new.category_confidence := null;
      new.category_review_required := true;
      new.category_rationale := case when source='deterministic_event'
        then 'Suggested from an explicit transaction purpose in the bank narration'
        else 'Suggested from the merchant; verify the actual purchase purpose' end;
    end if;
  end if;
  return new;
end;
$function$;

revoke all on function public.statement_merchant_category(text,text) from public,anon,authenticated;
revoke all on function public.suggest_statement_narration_category() from public,anon,authenticated;
grant execute on function public.statement_merchant_category(text,text) to service_role;

-- Backfill only unfinished, unlocked statements. A verified journal/signoff
-- is never silently revised, and no existing category or user correction changes.
with suggestions as materialized (
  select t.id,
    coalesce(public.statement_narration_category(
      coalesce(nullif(btrim(t.merchant_raw),''),t.description),t.direction::text),
      public.statement_merchant_category(
      coalesce(nullif(btrim(t.merchant_raw),''),t.description),t.direction::text)) as category_id,
    case when public.statement_narration_category(
      coalesce(nullif(btrim(t.merchant_raw),''),t.description),t.direction::text) is not null
      then 'deterministic_event' else 'deterministic_merchant' end as source
  from public.transactions t
  join public.documents d on d.id=t.document_id and d.workspace_id=t.workspace_id
  where t.processing_version in ('bankverto-groq-v1','bankverto-cloudflare-v2','bankverto-cloudflare-v1','bankverto-native-v1','bankverto-standalone-v1')
    and d.status='completed' and t.category_id is null and t.category_source is null
    and pg_try_advisory_xact_lock(hashtextextended(d.workspace_id::text,915))
    and not exists (
      select 1 from public.document_review_signoffs s
      where s.document_id=d.id and s.reopened_at is null
    )
    and not exists (
      select 1 from public.review_periods p
      where p.workspace_id=d.workspace_id and p.reopened_at is null
        and t.transaction_date between p.period_start and p.period_end
        and (p.financial_account_id=d.financial_account_id or exists (
          select 1 from public.client_documents cd
          where cd.document_id=d.id and cd.client_id=p.client_id
        ))
    )
)
update public.transactions t
set category_id=s.category_id,category_source=s.source,
    category_confidence=null,
    category_review_required=true,
    category_rationale=case when s.source='deterministic_event'
      then 'Suggested from an explicit transaction purpose in the bank narration'
      else 'Suggested from the merchant; verify the actual purchase purpose' end
from suggestions s
where t.id=s.id and s.category_id is not null
  and t.category_id is null and t.category_source is null;
