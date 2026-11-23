-- Evidence-led suggestions across Personal Finance and CA. Preserve manually assigned
-- categories, source narration, and signed-off/closed accounting periods.
-- Merchant identity is only a *suggestion* of purpose, never a confirmed expense.
-- Universal, conservative merchant fingerprint. Only purchase-like rows and
-- explicitly commercial UPI recipients qualify. Never fingerprint plain P2P.
create or replace function public.statement_merchant_alias_key(p_raw text)
returns text language plpgsql immutable set search_path = ''
as $function$
declare
  raw text:=btrim(coalesce(p_raw,''));
  fields text[];
  rail text;
  merchant text;
  index_no integer:=2;
  commercial boolean:=false;
begin
  if length(raw) not between 5 and 400 or raw ~* '\m(failed|pending|reversal|refund|rejected|cancelled|canceled)\M'
     then return null; end if;
  fields:=regexp_split_to_array(raw,'[/:|]');
  rail:=upper(btrim(fields[1]));
  if rail in ('PRCR','POS','ECOM','E-COM','CARD','CARD PURCHASE','PURCHASE','PCD') then
    merchant:=btrim(coalesce(fields[2],''));
  elsif rail in ('UPI','BHIM') then
    if coalesce(fields[index_no],'') ~ '^[0-9]{10,18}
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
  v_evidence text;
  v_memory public.merchant_memory%rowtype;
  v_alias text;
  v_alias_count integer:=0;
  v_rule public.ca_rules%rowtype;
  v_rule_matches integer;
  v_workspace_type text;
  v_category_kind text;
  v_suggested uuid;
  v_source text;
begin
  if new.processing_version not in (
    'bankverto-groq-v1','bankverto-cloudflare-v2','bankverto-cloudflare-v1',
    'bankverto-native-v1','bankverto-standalone-v1'
  ) then return new; end if;

  v_evidence := nullif(btrim(coalesce(nullif(new.merchant_raw,''),new.description)), '');
  if v_evidence is null then
    if new.category_id is null and new.category_source is null then
      new.category_review_required:=true;
      new.category_rationale:='Bank narration is missing; choose a supported category';
    end if;
    return new;
  end if;

  -- Resolve existing user-confirmed corrections before automatic suggestions.
  -- Exact source narration is deliberate: never assume two different recipients
  -- or reference-bearing transactions are identical merely because text overlaps.
  select * into v_memory from public.merchant_memory m
  where m.workspace_id=new.workspace_id and m.merchant_key=lower(v_evidence)
  limit 1;
  if not found then
    v_alias:=public.statement_merchant_alias_key(v_evidence);
    if v_alias is not null then
      -- Refuse ambiguous aliases even if every saved entry happens to use
      -- the same short merchant name; conflicting categories are never guessed.
      select count(distinct lower(m.canonical_name)||'|'||
          coalesce(m.category_id::text,'<null>')) into v_alias_count
      from public.merchant_memory m
      where m.workspace_id=new.workspace_id
        and public.statement_merchant_alias_key(m.merchant_key)=v_alias;
      if v_alias_count=1 then
        select * into v_memory from public.merchant_memory m
        where m.workspace_id=new.workspace_id
          and public.statement_merchant_alias_key(m.merchant_key)=v_alias
        order by m.updated_at desc,m.id limit 1;
      elsif v_alias_count>1 then
        if new.category_id is null and new.category_source is null then
          new.category_review_required:=true;
          new.category_rationale:='Conflicting saved merchant aliases; category needs confirmation';
        end if;
        return new;
      end if;
    end if;
  end if;
  if v_memory.id is not null then
    if coalesce(new.merchant_name_source,'') not in ('manual','merchant_memory','workspace_rule')
       and length(btrim(v_memory.canonical_name)) between 2 and 300
       and v_memory.canonical_name !~ '[/|:]'
       and v_memory.canonical_name !~ '[0-9]{5,}' then
      new.merchant_name := btrim(v_memory.canonical_name);
      new.merchant_name_source := 'merchant_memory';
      new.merchant_name_confidence := null;
      new.merchant_name_incomplete := false;
    end if;

    if new.category_source is distinct from 'manual' then
      -- A user clearing a category is also a deliberate correction. Do not
      -- silently overwrite that decision with a generic merchant guess.
      if v_memory.category_id is null then
        new.category_id := null;
        new.category_source := 'merchant_memory';
        new.category_confidence := null;
        new.category_review_required := true;
        new.category_rationale := 'Saved workspace correction left the category for review';
      else
        select c.kind::text into v_category_kind from public.categories c
        where c.id=v_memory.category_id
          and (c.workspace_id is null or c.workspace_id=new.workspace_id);
        if found and (v_category_kind='transfer'
          or (v_category_kind='expense' and new.direction::text='debit')
          or (v_category_kind='income' and new.direction::text='credit')) then
          new.category_id := v_memory.category_id;
          new.category_source := 'merchant_memory';
          new.category_confidence := null;
          new.category_review_required := false;
          new.category_rationale := 'Applied saved workspace correction';
        end if;
      end if;
    end if;
    -- Existing merchant memory takes priority even when a saved category is
    -- missing or no longer compatible with the direction of this transaction.
    if new.category_source is null and new.category_id is null then
      new.category_review_required:=true;
      new.category_rationale:='Saved workspace correction requires category review';
    end if;
    return new;
  end if;

  select w.workspace_type into v_workspace_type
  from public.workspaces w where w.id=new.workspace_id;
  if v_workspace_type='ca' then
    -- Match literal rule text only. Two matching rules are treated as ambiguous
    -- rather than guessing which one a CA intended to win.
    select count(*) into v_rule_matches from (
      select r.id from public.ca_rules r
      where r.workspace_id=new.workspace_id and r.enabled
        and length(btrim(r.pattern)) between 3 and 500
        and position(lower(btrim(r.pattern)) in lower(v_evidence))>0
      limit 2
    ) matching;
    if v_rule_matches=1 then
      select * into v_rule from public.ca_rules r
      where r.workspace_id=new.workspace_id and r.enabled
        and length(btrim(r.pattern)) between 3 and 500
        and position(lower(btrim(r.pattern)) in lower(v_evidence))>0
      limit 1;
      if nullif(btrim(v_rule.merchant_name),'') is not null
         and coalesce(new.merchant_name_source,'') not in ('manual','merchant_memory') then
        new.merchant_name:=btrim(v_rule.merchant_name);
        new.merchant_name_source:='workspace_rule';
        new.merchant_name_confidence:=null;
        new.merchant_name_incomplete:=false;
      end if;
      if v_rule.category_id is not null and new.category_source is distinct from 'manual' then
        select c.kind::text into v_category_kind from public.categories c
        where c.id=v_rule.category_id
          and (c.workspace_id is null or c.workspace_id=new.workspace_id);
        if found and (v_category_kind='transfer'
          or (v_category_kind='expense' and new.direction::text='debit')
          or (v_category_kind='income' and new.direction::text='credit')) then
          new.category_id:=v_rule.category_id;
          new.category_source:='workspace_rule';
          new.category_confidence:=null;
          new.category_review_required:=true;
          new.category_rationale:='Suggested by an enabled CA workspace rule';
        end if;
      end if;
    elsif v_rule_matches>1 then
      -- Never resolve conflicting CA rule matches by incidental database order.
      if new.category_id is null and new.category_source is null then
        new.category_review_required:=true;
        new.category_rationale:='Multiple CA rules match; select the correct category';
      end if;
      return new;
    end if;
  end if;

  -- Rules with no explicit category may still supply a display name.
  -- Never replace manual, memory, or CA categorization.
  if new.category_id is not null or new.category_source is not null then return new; end if;
  v_suggested:=public.statement_narration_category(v_evidence,new.direction::text);
  if v_suggested is not null then
    v_source:='deterministic_event';
  else
    v_suggested:=public.statement_merchant_category(v_evidence,new.direction::text);
    v_source:='deterministic_merchant';
  end if;
  if v_suggested is not null then
    new.category_id:=v_suggested;
    new.category_source:=v_source;
    new.category_confidence:=null;
    new.category_review_required:=true;
    new.category_rationale:=case when v_source='deterministic_event'
      then 'Suggested from an explicit purpose in bank narration'
      else 'Suggested from merchant identity; confirm purchase purpose' end;
  elsif new.category_id is null and new.category_source is null then
    new.category_review_required:=true;
    new.category_rationale:='Category purpose not established from the narration';
  end if;
  return new;
end;
$function$;

revoke all on function public.statement_merchant_category(text,text) from public,anon,authenticated;
revoke all on function public.suggest_statement_narration_category() from public,anon,authenticated;
grant execute on function public.statement_merchant_category(text,text) to service_role;

-- Keep new and edited transactions with a required but missing category
-- under review. This also applies to direct RPC calls, not only the React form.
create or replace function public.keep_uncategorized_transactions_under_review()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  if new.category_id is null
     and new.category_review_required
     and new.review_required is distinct from true then
    new.review_required:=true;
  end if;
  return new;
end;
$function$;

create trigger zz_require_category_before_review
before insert or update of review_required,category_id,category_review_required
on public.transactions for each row
execute function public.keep_uncategorized_transactions_under_review();

revoke all on function public.keep_uncategorized_transactions_under_review()
  from public,anon,authenticated;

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
    -- Existing explicit decisions outrank backfilled merchant heuristics.
    and not exists (
      select 1 from public.merchant_memory m where m.workspace_id=t.workspace_id
        and (
          m.merchant_key=lower(btrim(coalesce(nullif(t.merchant_raw,''),t.description,'')))
          or (public.statement_merchant_alias_key(coalesce(nullif(t.merchant_raw,''),t.description)) is not null
            and public.statement_merchant_alias_key(m.merchant_key)=
              public.statement_merchant_alias_key(coalesce(nullif(t.merchant_raw,''),t.description)))
        )
    )
    and not exists (
      select 1 from public.ca_rules r where r.workspace_id=t.workspace_id and r.enabled
        and length(btrim(r.pattern)) between 3 and 500
        and position(lower(btrim(r.pattern)) in lower(coalesce(nullif(t.merchant_raw,''),t.description,'')))>0
    )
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
 then index_no:=index_no+1; end if;
    if upper(btrim(coalesce(fields[index_no],''))) in ('DR','CR','DEBIT','CREDIT') then index_no:=index_no+1; end if;
    if upper(btrim(coalesce(fields[index_no],''))) in ('P2M','MERCHANT') then
      commercial:=true; index_no:=index_no+1;
    end if;
    merchant:=btrim(coalesce(fields[index_no],''));
    if not commercial and merchant !~* '\m(marketplace|supermarket|stores?|shops?|restaurant|pharmacy|retail|services|technologies|limited|ltd|llp|inc|corp|online|digital)\M' then
      return null;
    end if;
  else return null;
  end if;
  merchant:=lower(btrim(regexp_replace(merchant,'[[:space:]]+[a-zA-Z]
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
  v_evidence text;
  v_memory public.merchant_memory%rowtype;
  v_rule public.ca_rules%rowtype;
  v_rule_matches integer;
  v_workspace_type text;
  v_category_kind text;
  v_suggested uuid;
  v_source text;
begin
  if new.processing_version not in (
    'bankverto-groq-v1','bankverto-cloudflare-v2','bankverto-cloudflare-v1',
    'bankverto-native-v1','bankverto-standalone-v1'
  ) then return new; end if;

  v_evidence := nullif(btrim(coalesce(nullif(new.merchant_raw,''),new.description)), '');
  if v_evidence is null then
    if new.category_id is null and new.category_source is null then
      new.category_review_required:=true;
      new.category_rationale:='Bank narration is missing; choose a supported category';
    end if;
    return new;
  end if;

  -- Resolve existing user-confirmed corrections before automatic suggestions.
  -- Exact source narration is deliberate: never assume two different recipients
  -- or reference-bearing transactions are identical merely because text overlaps.
  select * into v_memory from public.merchant_memory m
  where m.workspace_id=new.workspace_id and m.merchant_key=lower(v_evidence)
  limit 1;
  if found then
    if coalesce(new.merchant_name_source,'') not in ('manual','merchant_memory','workspace_rule')
       and length(btrim(v_memory.canonical_name)) between 2 and 300
       and v_memory.canonical_name !~ '[/|:]'
       and v_memory.canonical_name !~ '[0-9]{5,}' then
      new.merchant_name := btrim(v_memory.canonical_name);
      new.merchant_name_source := 'merchant_memory';
      new.merchant_name_confidence := null;
      new.merchant_name_incomplete := false;
    end if;

    if new.category_source is distinct from 'manual' then
      -- A user clearing a category is also a deliberate correction. Do not
      -- silently overwrite that decision with a generic merchant guess.
      if v_memory.category_id is null then
        new.category_id := null;
        new.category_source := 'merchant_memory';
        new.category_confidence := null;
        new.category_review_required := true;
        new.category_rationale := 'Saved workspace correction left the category for review';
      else
        select c.kind::text into v_category_kind from public.categories c
        where c.id=v_memory.category_id
          and (c.workspace_id is null or c.workspace_id=new.workspace_id);
        if found and (v_category_kind='transfer'
          or (v_category_kind='expense' and new.direction::text='debit')
          or (v_category_kind='income' and new.direction::text='credit')) then
          new.category_id := v_memory.category_id;
          new.category_source := 'merchant_memory';
          new.category_confidence := null;
          new.category_review_required := false;
          new.category_rationale := 'Applied saved workspace correction';
        end if;
      end if;
    end if;
    -- Existing merchant memory takes priority even when a saved category is
    -- missing or no longer compatible with the direction of this transaction.
    if new.category_source is null and new.category_id is null then
      new.category_review_required:=true;
      new.category_rationale:='Saved workspace correction requires category review';
    end if;
    return new;
  end if;

  select w.workspace_type into v_workspace_type
  from public.workspaces w where w.id=new.workspace_id;
  if v_workspace_type='ca' then
    -- Match literal rule text only. Two matching rules are treated as ambiguous
    -- rather than guessing which one a CA intended to win.
    select count(*) into v_rule_matches from (
      select r.id from public.ca_rules r
      where r.workspace_id=new.workspace_id and r.enabled
        and length(btrim(r.pattern)) between 3 and 500
        and position(lower(btrim(r.pattern)) in lower(v_evidence))>0
      limit 2
    ) matching;
    if v_rule_matches=1 then
      select * into v_rule from public.ca_rules r
      where r.workspace_id=new.workspace_id and r.enabled
        and length(btrim(r.pattern)) between 3 and 500
        and position(lower(btrim(r.pattern)) in lower(v_evidence))>0
      limit 1;
      if nullif(btrim(v_rule.merchant_name),'') is not null
         and coalesce(new.merchant_name_source,'') not in ('manual','merchant_memory') then
        new.merchant_name:=btrim(v_rule.merchant_name);
        new.merchant_name_source:='workspace_rule';
        new.merchant_name_confidence:=null;
        new.merchant_name_incomplete:=false;
      end if;
      if v_rule.category_id is not null and new.category_source is distinct from 'manual' then
        select c.kind::text into v_category_kind from public.categories c
        where c.id=v_rule.category_id
          and (c.workspace_id is null or c.workspace_id=new.workspace_id);
        if found and (v_category_kind='transfer'
          or (v_category_kind='expense' and new.direction::text='debit')
          or (v_category_kind='income' and new.direction::text='credit')) then
          new.category_id:=v_rule.category_id;
          new.category_source:='workspace_rule';
          new.category_confidence:=null;
          new.category_review_required:=true;
          new.category_rationale:='Suggested by an enabled CA workspace rule';
        end if;
      end if;
    elsif v_rule_matches>1 then
      -- Never resolve conflicting CA rule matches by incidental database order.
      if new.category_id is null and new.category_source is null then
        new.category_review_required:=true;
        new.category_rationale:='Multiple CA rules match; select the correct category';
      end if;
      return new;
    end if;
  end if;

  -- Rules with no explicit category may still supply a display name.
  -- Never replace manual, memory, or CA categorization.
  if new.category_id is not null or new.category_source is not null then return new; end if;
  v_suggested:=public.statement_narration_category(v_evidence,new.direction::text);
  if v_suggested is not null then
    v_source:='deterministic_event';
  else
    v_suggested:=public.statement_merchant_category(v_evidence,new.direction::text);
    v_source:='deterministic_merchant';
  end if;
  if v_suggested is not null then
    new.category_id:=v_suggested;
    new.category_source:=v_source;
    new.category_confidence:=null;
    new.category_review_required:=true;
    new.category_rationale:=case when v_source='deterministic_event'
      then 'Suggested from an explicit purpose in bank narration'
      else 'Suggested from merchant identity; confirm purchase purpose' end;
  elsif new.category_id is null and new.category_source is null then
    new.category_review_required:=true;
    new.category_rationale:='Category purpose not established from the narration';
  end if;
  return new;
end;
$function$;

revoke all on function public.statement_merchant_category(text,text) from public,anon,authenticated;
revoke all on function public.suggest_statement_narration_category() from public,anon,authenticated;
grant execute on function public.statement_merchant_category(text,text) to service_role;

-- Keep new and edited transactions with a required but missing category
-- under review. This also applies to direct RPC calls, not only the React form.
create or replace function public.keep_uncategorized_transactions_under_review()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  if new.category_id is null
     and new.category_review_required
     and new.review_required is distinct from true then
    new.review_required:=true;
  end if;
  return new;
end;
$function$;

create trigger zz_require_category_before_review
before insert or update of review_required,category_id,category_review_required
on public.transactions for each row
execute function public.keep_uncategorized_transactions_under_review();

revoke all on function public.keep_uncategorized_transactions_under_review()
  from public,anon,authenticated;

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
    -- Existing explicit decisions outrank backfilled merchant heuristics.
    and not exists (
      select 1 from public.merchant_memory m where m.workspace_id=t.workspace_id
        and m.merchant_key=lower(btrim(coalesce(nullif(t.merchant_raw,''),t.description,'')))
    )
    and not exists (
      select 1 from public.ca_rules r where r.workspace_id=t.workspace_id and r.enabled
        and length(btrim(r.pattern)) between 3 and 500
        and position(lower(btrim(r.pattern)) in lower(coalesce(nullif(t.merchant_raw,''),t.description,'')))>0
    )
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
,'','g')));
  merchant:=btrim(regexp_replace(merchant,'[[:space:]_.,-]+',' ','g'));
  if length(merchant) not between 3 and 90
     or merchant ~ '[/@:|]'
     or merchant ~ '[0-9]{5,}'
     or merchant ~* '^(payment|merchant|unknown|transfer|debit|credit|transaction|reference|person|customer|bank|store|shop)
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
  v_evidence text;
  v_memory public.merchant_memory%rowtype;
  v_rule public.ca_rules%rowtype;
  v_rule_matches integer;
  v_workspace_type text;
  v_category_kind text;
  v_suggested uuid;
  v_source text;
begin
  if new.processing_version not in (
    'bankverto-groq-v1','bankverto-cloudflare-v2','bankverto-cloudflare-v1',
    'bankverto-native-v1','bankverto-standalone-v1'
  ) then return new; end if;

  v_evidence := nullif(btrim(coalesce(nullif(new.merchant_raw,''),new.description)), '');
  if v_evidence is null then
    if new.category_id is null and new.category_source is null then
      new.category_review_required:=true;
      new.category_rationale:='Bank narration is missing; choose a supported category';
    end if;
    return new;
  end if;

  -- Resolve existing user-confirmed corrections before automatic suggestions.
  -- Exact source narration is deliberate: never assume two different recipients
  -- or reference-bearing transactions are identical merely because text overlaps.
  select * into v_memory from public.merchant_memory m
  where m.workspace_id=new.workspace_id and m.merchant_key=lower(v_evidence)
  limit 1;
  if found then
    if coalesce(new.merchant_name_source,'') not in ('manual','merchant_memory','workspace_rule')
       and length(btrim(v_memory.canonical_name)) between 2 and 300
       and v_memory.canonical_name !~ '[/|:]'
       and v_memory.canonical_name !~ '[0-9]{5,}' then
      new.merchant_name := btrim(v_memory.canonical_name);
      new.merchant_name_source := 'merchant_memory';
      new.merchant_name_confidence := null;
      new.merchant_name_incomplete := false;
    end if;

    if new.category_source is distinct from 'manual' then
      -- A user clearing a category is also a deliberate correction. Do not
      -- silently overwrite that decision with a generic merchant guess.
      if v_memory.category_id is null then
        new.category_id := null;
        new.category_source := 'merchant_memory';
        new.category_confidence := null;
        new.category_review_required := true;
        new.category_rationale := 'Saved workspace correction left the category for review';
      else
        select c.kind::text into v_category_kind from public.categories c
        where c.id=v_memory.category_id
          and (c.workspace_id is null or c.workspace_id=new.workspace_id);
        if found and (v_category_kind='transfer'
          or (v_category_kind='expense' and new.direction::text='debit')
          or (v_category_kind='income' and new.direction::text='credit')) then
          new.category_id := v_memory.category_id;
          new.category_source := 'merchant_memory';
          new.category_confidence := null;
          new.category_review_required := false;
          new.category_rationale := 'Applied saved workspace correction';
        end if;
      end if;
    end if;
    -- Existing merchant memory takes priority even when a saved category is
    -- missing or no longer compatible with the direction of this transaction.
    if new.category_source is null and new.category_id is null then
      new.category_review_required:=true;
      new.category_rationale:='Saved workspace correction requires category review';
    end if;
    return new;
  end if;

  select w.workspace_type into v_workspace_type
  from public.workspaces w where w.id=new.workspace_id;
  if v_workspace_type='ca' then
    -- Match literal rule text only. Two matching rules are treated as ambiguous
    -- rather than guessing which one a CA intended to win.
    select count(*) into v_rule_matches from (
      select r.id from public.ca_rules r
      where r.workspace_id=new.workspace_id and r.enabled
        and length(btrim(r.pattern)) between 3 and 500
        and position(lower(btrim(r.pattern)) in lower(v_evidence))>0
      limit 2
    ) matching;
    if v_rule_matches=1 then
      select * into v_rule from public.ca_rules r
      where r.workspace_id=new.workspace_id and r.enabled
        and length(btrim(r.pattern)) between 3 and 500
        and position(lower(btrim(r.pattern)) in lower(v_evidence))>0
      limit 1;
      if nullif(btrim(v_rule.merchant_name),'') is not null
         and coalesce(new.merchant_name_source,'') not in ('manual','merchant_memory') then
        new.merchant_name:=btrim(v_rule.merchant_name);
        new.merchant_name_source:='workspace_rule';
        new.merchant_name_confidence:=null;
        new.merchant_name_incomplete:=false;
      end if;
      if v_rule.category_id is not null and new.category_source is distinct from 'manual' then
        select c.kind::text into v_category_kind from public.categories c
        where c.id=v_rule.category_id
          and (c.workspace_id is null or c.workspace_id=new.workspace_id);
        if found and (v_category_kind='transfer'
          or (v_category_kind='expense' and new.direction::text='debit')
          or (v_category_kind='income' and new.direction::text='credit')) then
          new.category_id:=v_rule.category_id;
          new.category_source:='workspace_rule';
          new.category_confidence:=null;
          new.category_review_required:=true;
          new.category_rationale:='Suggested by an enabled CA workspace rule';
        end if;
      end if;
    elsif v_rule_matches>1 then
      -- Never resolve conflicting CA rule matches by incidental database order.
      if new.category_id is null and new.category_source is null then
        new.category_review_required:=true;
        new.category_rationale:='Multiple CA rules match; select the correct category';
      end if;
      return new;
    end if;
  end if;

  -- Rules with no explicit category may still supply a display name.
  -- Never replace manual, memory, or CA categorization.
  if new.category_id is not null or new.category_source is not null then return new; end if;
  v_suggested:=public.statement_narration_category(v_evidence,new.direction::text);
  if v_suggested is not null then
    v_source:='deterministic_event';
  else
    v_suggested:=public.statement_merchant_category(v_evidence,new.direction::text);
    v_source:='deterministic_merchant';
  end if;
  if v_suggested is not null then
    new.category_id:=v_suggested;
    new.category_source:=v_source;
    new.category_confidence:=null;
    new.category_review_required:=true;
    new.category_rationale:=case when v_source='deterministic_event'
      then 'Suggested from an explicit purpose in bank narration'
      else 'Suggested from merchant identity; confirm purchase purpose' end;
  elsif new.category_id is null and new.category_source is null then
    new.category_review_required:=true;
    new.category_rationale:='Category purpose not established from the narration';
  end if;
  return new;
end;
$function$;

revoke all on function public.statement_merchant_category(text,text) from public,anon,authenticated;
revoke all on function public.suggest_statement_narration_category() from public,anon,authenticated;
grant execute on function public.statement_merchant_category(text,text) to service_role;

-- Keep new and edited transactions with a required but missing category
-- under review. This also applies to direct RPC calls, not only the React form.
create or replace function public.keep_uncategorized_transactions_under_review()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  if new.category_id is null
     and new.category_review_required
     and new.review_required is distinct from true then
    new.review_required:=true;
  end if;
  return new;
end;
$function$;

create trigger zz_require_category_before_review
before insert or update of review_required,category_id,category_review_required
on public.transactions for each row
execute function public.keep_uncategorized_transactions_under_review();

revoke all on function public.keep_uncategorized_transactions_under_review()
  from public,anon,authenticated;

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
    -- Existing explicit decisions outrank backfilled merchant heuristics.
    and not exists (
      select 1 from public.merchant_memory m where m.workspace_id=t.workspace_id
        and m.merchant_key=lower(btrim(coalesce(nullif(t.merchant_raw,''),t.description,'')))
    )
    and not exists (
      select 1 from public.ca_rules r where r.workspace_id=t.workspace_id and r.enabled
        and length(btrim(r.pattern)) between 3 and 500
        and position(lower(btrim(r.pattern)) in lower(coalesce(nullif(t.merchant_raw,''),t.description,'')))>0
    )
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

     or merchant !~ '[[:alpha:]]{3,}'
    then return null; end if;
  return merchant;
end;
$function$;

create index if not exists merchant_memory_normalized_alias_idx
  on public.merchant_memory(workspace_id,public.statement_merchant_alias_key(merchant_key))
  where public.statement_merchant_alias_key(merchant_key) is not null;
revoke all on function public.statement_merchant_alias_key(text) from public,anon,authenticated;
grant execute on function public.statement_merchant_alias_key(text) to service_role;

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
  v_evidence text;
  v_memory public.merchant_memory%rowtype;
  v_rule public.ca_rules%rowtype;
  v_rule_matches integer;
  v_workspace_type text;
  v_category_kind text;
  v_suggested uuid;
  v_source text;
begin
  if new.processing_version not in (
    'bankverto-groq-v1','bankverto-cloudflare-v2','bankverto-cloudflare-v1',
    'bankverto-native-v1','bankverto-standalone-v1'
  ) then return new; end if;

  v_evidence := nullif(btrim(coalesce(nullif(new.merchant_raw,''),new.description)), '');
  if v_evidence is null then
    if new.category_id is null and new.category_source is null then
      new.category_review_required:=true;
      new.category_rationale:='Bank narration is missing; choose a supported category';
    end if;
    return new;
  end if;

  -- Resolve existing user-confirmed corrections before automatic suggestions.
  -- Exact source narration is deliberate: never assume two different recipients
  -- or reference-bearing transactions are identical merely because text overlaps.
  select * into v_memory from public.merchant_memory m
  where m.workspace_id=new.workspace_id and m.merchant_key=lower(v_evidence)
  limit 1;
  if found then
    if coalesce(new.merchant_name_source,'') not in ('manual','merchant_memory','workspace_rule')
       and length(btrim(v_memory.canonical_name)) between 2 and 300
       and v_memory.canonical_name !~ '[/|:]'
       and v_memory.canonical_name !~ '[0-9]{5,}' then
      new.merchant_name := btrim(v_memory.canonical_name);
      new.merchant_name_source := 'merchant_memory';
      new.merchant_name_confidence := null;
      new.merchant_name_incomplete := false;
    end if;

    if new.category_source is distinct from 'manual' then
      -- A user clearing a category is also a deliberate correction. Do not
      -- silently overwrite that decision with a generic merchant guess.
      if v_memory.category_id is null then
        new.category_id := null;
        new.category_source := 'merchant_memory';
        new.category_confidence := null;
        new.category_review_required := true;
        new.category_rationale := 'Saved workspace correction left the category for review';
      else
        select c.kind::text into v_category_kind from public.categories c
        where c.id=v_memory.category_id
          and (c.workspace_id is null or c.workspace_id=new.workspace_id);
        if found and (v_category_kind='transfer'
          or (v_category_kind='expense' and new.direction::text='debit')
          or (v_category_kind='income' and new.direction::text='credit')) then
          new.category_id := v_memory.category_id;
          new.category_source := 'merchant_memory';
          new.category_confidence := null;
          new.category_review_required := false;
          new.category_rationale := 'Applied saved workspace correction';
        end if;
      end if;
    end if;
    -- Existing merchant memory takes priority even when a saved category is
    -- missing or no longer compatible with the direction of this transaction.
    if new.category_source is null and new.category_id is null then
      new.category_review_required:=true;
      new.category_rationale:='Saved workspace correction requires category review';
    end if;
    return new;
  end if;

  select w.workspace_type into v_workspace_type
  from public.workspaces w where w.id=new.workspace_id;
  if v_workspace_type='ca' then
    -- Match literal rule text only. Two matching rules are treated as ambiguous
    -- rather than guessing which one a CA intended to win.
    select count(*) into v_rule_matches from (
      select r.id from public.ca_rules r
      where r.workspace_id=new.workspace_id and r.enabled
        and length(btrim(r.pattern)) between 3 and 500
        and position(lower(btrim(r.pattern)) in lower(v_evidence))>0
      limit 2
    ) matching;
    if v_rule_matches=1 then
      select * into v_rule from public.ca_rules r
      where r.workspace_id=new.workspace_id and r.enabled
        and length(btrim(r.pattern)) between 3 and 500
        and position(lower(btrim(r.pattern)) in lower(v_evidence))>0
      limit 1;
      if nullif(btrim(v_rule.merchant_name),'') is not null
         and coalesce(new.merchant_name_source,'') not in ('manual','merchant_memory') then
        new.merchant_name:=btrim(v_rule.merchant_name);
        new.merchant_name_source:='workspace_rule';
        new.merchant_name_confidence:=null;
        new.merchant_name_incomplete:=false;
      end if;
      if v_rule.category_id is not null and new.category_source is distinct from 'manual' then
        select c.kind::text into v_category_kind from public.categories c
        where c.id=v_rule.category_id
          and (c.workspace_id is null or c.workspace_id=new.workspace_id);
        if found and (v_category_kind='transfer'
          or (v_category_kind='expense' and new.direction::text='debit')
          or (v_category_kind='income' and new.direction::text='credit')) then
          new.category_id:=v_rule.category_id;
          new.category_source:='workspace_rule';
          new.category_confidence:=null;
          new.category_review_required:=true;
          new.category_rationale:='Suggested by an enabled CA workspace rule';
        end if;
      end if;
    elsif v_rule_matches>1 then
      -- Never resolve conflicting CA rule matches by incidental database order.
      if new.category_id is null and new.category_source is null then
        new.category_review_required:=true;
        new.category_rationale:='Multiple CA rules match; select the correct category';
      end if;
      return new;
    end if;
  end if;

  -- Rules with no explicit category may still supply a display name.
  -- Never replace manual, memory, or CA categorization.
  if new.category_id is not null or new.category_source is not null then return new; end if;
  v_suggested:=public.statement_narration_category(v_evidence,new.direction::text);
  if v_suggested is not null then
    v_source:='deterministic_event';
  else
    v_suggested:=public.statement_merchant_category(v_evidence,new.direction::text);
    v_source:='deterministic_merchant';
  end if;
  if v_suggested is not null then
    new.category_id:=v_suggested;
    new.category_source:=v_source;
    new.category_confidence:=null;
    new.category_review_required:=true;
    new.category_rationale:=case when v_source='deterministic_event'
      then 'Suggested from an explicit purpose in bank narration'
      else 'Suggested from merchant identity; confirm purchase purpose' end;
  elsif new.category_id is null and new.category_source is null then
    new.category_review_required:=true;
    new.category_rationale:='Category purpose not established from the narration';
  end if;
  return new;
end;
$function$;

revoke all on function public.statement_merchant_category(text,text) from public,anon,authenticated;
revoke all on function public.suggest_statement_narration_category() from public,anon,authenticated;
grant execute on function public.statement_merchant_category(text,text) to service_role;

-- Keep new and edited transactions with a required but missing category
-- under review. This also applies to direct RPC calls, not only the React form.
create or replace function public.keep_uncategorized_transactions_under_review()
returns trigger language plpgsql set search_path = ''
as $function$
begin
  if new.category_id is null
     and new.category_review_required
     and new.review_required is distinct from true then
    new.review_required:=true;
  end if;
  return new;
end;
$function$;

create trigger zz_require_category_before_review
before insert or update of review_required,category_id,category_review_required
on public.transactions for each row
execute function public.keep_uncategorized_transactions_under_review();

revoke all on function public.keep_uncategorized_transactions_under_review()
  from public,anon,authenticated;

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
    -- Existing explicit decisions outrank backfilled merchant heuristics.
    and not exists (
      select 1 from public.merchant_memory m where m.workspace_id=t.workspace_id
        and m.merchant_key=lower(btrim(coalesce(nullif(t.merchant_raw,''),t.description,'')))
    )
    and not exists (
      select 1 from public.ca_rules r where r.workspace_id=t.workspace_id and r.enabled
        and length(btrim(r.pattern)) between 3 and 500
        and position(lower(btrim(r.pattern)) in lower(coalesce(nullif(t.merchant_raw,''),t.description,'')))>0
    )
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
