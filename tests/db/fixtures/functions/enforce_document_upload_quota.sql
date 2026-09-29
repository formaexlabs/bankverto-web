CREATE OR REPLACE FUNCTION public.enforce_document_upload_quota()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_used integer;
begin
  if public.is_admin() then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.uploaded_by::text,0));
  select count(*)::integer into v_used from public.documents d
   where d.uploaded_by=new.uploaded_by
     and d.created_at>=date_trunc('month',now())
     and d.created_at<date_trunc('month',now())+interval '1 month';
  if v_used>=5 then raise exception 'monthly_upload_limit_reached'; end if;
  new.created_at:=now();
  return new;
end;
$function$
