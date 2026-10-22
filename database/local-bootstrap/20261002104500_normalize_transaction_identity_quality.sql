-- Keep transaction-name completeness tied to evidence, not string length.
-- IMPS counterparties may be short personal names; humanize honorifics/initials
-- without adding letters, and only keep incomplete state for explicit commercial
-- truncation signatures that require resolution.
create or replace function public.normalize_transaction_identity_quality()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  person_style boolean := false;
begin
  if new.payment_rail = 'imps'
     and nullif(trim(coalesce(new.merchant_name, '')), '') is not null
  then
    person_style := trim(new.merchant_name) ~*
      '^(?:(?:prof|dr|mr|mrs|ms)[.]?[[:space:]]+|(?:[a-z][.]?[[:space:]]+){1,3})[a-z]';

    if person_style then
      new.merchant_name := regexp_replace(
        new.merchant_name,
        '^(Prof|Dr|Mr|Mrs|Ms)[.]?[[:space:]]+',
        E'\\1. ',
        'i'
      );
      new.merchant_name := regexp_replace(
        new.merchant_name,
        '^([A-Za-z])[.]?[[:space:]]+([A-Za-z])[.]?[[:space:]]+([A-Za-z])[.]?[[:space:]]+',
        E'\\1. \\2. \\3. '
      );
      new.merchant_name := regexp_replace(
        new.merchant_name,
        '^([A-Za-z])[.]?[[:space:]]+([A-Za-z])[.]?[[:space:]]+',
        E'\\1. \\2. '
      );
      new.merchant_name := regexp_replace(
        new.merchant_name,
        '^([A-Za-z])[.]?[[:space:]]+',
        E'\\1. '
      );
    end if;

    if coalesce(new.merchant_name_incomplete, false)
       and (
         person_style
         or trim(new.merchant_name) !~*
           '(homeopa|educ|educatio|corporat|corporati|marketpla|technolo|payme|imag|prepaid[[:space:]]+rec|sol)[.]?$'
       )
    then
      new.merchant_name_incomplete := false;
      if new.merchant_name_source = 'source_fragment' then
        new.merchant_name_source := 'statement_evidence';
        new.merchant_name_confidence := greatest(coalesce(new.merchant_name_confidence, 0), 0.90);
      end if;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.normalize_transaction_identity_quality() from public, anon, authenticated;
grant execute on function public.normalize_transaction_identity_quality() to postgres, service_role;

drop trigger if exists normalize_transaction_identity_quality on public.transactions;
create trigger normalize_transaction_identity_quality
before insert or update of merchant_name, merchant_name_source, merchant_name_confidence, merchant_name_incomplete, payment_rail
on public.transactions
for each row execute function public.normalize_transaction_identity_quality();
