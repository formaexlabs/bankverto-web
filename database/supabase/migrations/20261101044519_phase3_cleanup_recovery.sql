-- Phase 3: bounded source recovery and durable, service-only deletion retries.
BEGIN;
ALTER TABLE public.processing_jobs
  ADD COLUMN recovery_expires_at timestamptz NOT NULL DEFAULT (now()+interval '7 days'),
  ADD COLUMN recovery_expired_at timestamptz;
-- The default deliberately gives existing jobs seven days of rollout grace.
ALTER TABLE public.documents ADD COLUMN source_retention_hold boolean NOT NULL DEFAULT false;
ALTER TABLE public.statement_source_cleanup ADD COLUMN reason text NOT NULL DEFAULT 'completed'
  CHECK(reason IN ('completed','recovery_expired'));
CREATE INDEX processing_recovery_expiry_idx ON public.processing_jobs(recovery_expires_at,id)
  WHERE status <> 'completed';
CREATE INDEX processing_secret_expiry_idx ON public.processing_jobs(input_secret_expires_at,id) WHERE input_secret_ciphertext IS NOT NULL;
CREATE INDEX statement_source_cleanup_due_idx ON public.statement_source_cleanup(created_at,document_id);
CREATE TABLE public.source_cleanup_retries(
  bucket text NOT NULL CHECK(bucket IN ('bank-statements','format-support','bankverto-exports')),
  storage_path text NOT NULL CHECK(length(storage_path) BETWEEN 1 AND 2048),
  attempts integer NOT NULL DEFAULT 1 CHECK(attempts>0),
  last_error_code text NOT NULL CHECK(last_error_code IN ('storage_delete_failed','cleanup_verification_failed')),
  next_attempt_at timestamptz NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(bucket,storage_path)
);
CREATE INDEX source_cleanup_retry_due_idx ON public.source_cleanup_retries(next_attempt_at);
ALTER TABLE public.source_cleanup_retries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.source_cleanup_retries FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.source_cleanup_retries TO service_role;

CREATE FUNCTION public.guard_processing_recovery_expiry() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  NEW.recovery_expires_at:=least(coalesce(NEW.recovery_expires_at,now()+interval '7 days'),now()+interval '7 days');
 ELSE
  IF NEW.recovery_expires_at IS DISTINCT FROM OLD.recovery_expires_at
     OR (OLD.recovery_expired_at IS NOT NULL AND NEW.recovery_expired_at IS DISTINCT FROM OLD.recovery_expired_at)
  THEN RAISE EXCEPTION 'recovery_expiry_immutable'; END IF;
  IF NEW.status::text IN ('queued','processing')
     AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.worker_id IS DISTINCT FROM OLD.worker_id) AND
     (OLD.recovery_expired_at IS NOT NULL OR
       (NEW.recovery_expires_at<=now() AND NOT
        (OLD.status::text='processing' AND OLD.lease_until>now() AND NEW.worker_id IS NOT DISTINCT FROM OLD.worker_id)))
  THEN RAISE EXCEPTION 'recovery_window_expired'; END IF;
 END IF;
 RETURN NEW;
END;$$;
CREATE TRIGGER processing_recovery_expiry BEFORE INSERT OR UPDATE ON public.processing_jobs
 FOR EACH ROW EXECUTE FUNCTION public.guard_processing_recovery_expiry();
CREATE FUNCTION public.guard_source_retention_hold() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF current_user NOT IN ('service_role','postgres','supabase_admin')
    AND (CASE WHEN TG_OP='INSERT' THEN NEW.source_retention_hold
      ELSE NEW.source_retention_hold IS DISTINCT FROM OLD.source_retention_hold END)
 THEN RAISE EXCEPTION 'retention_hold_service_only'; END IF;
 RETURN NEW;
END;$$;
CREATE TRIGGER source_retention_hold BEFORE INSERT OR UPDATE ON public.documents
 FOR EACH ROW EXECUTE FUNCTION public.guard_source_retention_hold();

CREATE FUNCTION public.source_cleanup_retry_due(p_bucket text,p_storage_path text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT NOT EXISTS(SELECT 1 FROM public.source_cleanup_retries r
  WHERE r.bucket=p_bucket AND r.storage_path=p_storage_path AND r.next_attempt_at>now());
$$;
CREATE FUNCTION public.record_source_cleanup_failure(p_bucket text,p_storage_path text,p_error_code text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 -- A lost response can arrive after both deletion and its receipt committed.
 -- Do not recreate path-bearing retry metadata for an already absent orphan
 -- or a target whose authoritative receipt is complete.
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id=p_bucket AND name=p_storage_path)
   AND NOT (p_bucket='bank-statements' AND EXISTS(SELECT 1 FROM public.statement_source_cleanup WHERE storage_path=p_storage_path))
   AND NOT (p_bucket='format-support' AND EXISTS(SELECT 1 FROM public.format_support_uploads WHERE storage_path=p_storage_path AND source_deleted_at IS NULL))
   AND NOT (p_bucket='bankverto-exports' AND EXISTS(SELECT 1 FROM public.exports WHERE storage_path=p_storage_path))
 THEN
  DELETE FROM public.source_cleanup_retries WHERE bucket=p_bucket AND storage_path=p_storage_path;
  RETURN true;
 END IF;
 INSERT INTO public.source_cleanup_retries(bucket,storage_path,last_error_code,next_attempt_at)
 VALUES(p_bucket,p_storage_path,p_error_code,now()+interval '1 minute')
 ON CONFLICT(bucket,storage_path) DO UPDATE SET attempts=least(source_cleanup_retries.attempts+1,1000000),
  last_error_code=excluded.last_error_code,updated_at=now(),
  next_attempt_at=now()+least(21600,60*power(2,least(source_cleanup_retries.attempts,9))) * interval '1 second';
 RETURN true;
END;$$;

CREATE FUNCTION public.expire_processing_recovery(p_limit integer DEFAULT 100,p_job_id uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE item record; expired integer:=0;
BEGIN
 -- Refusing an expired secret is not erasure; remove the encrypted bytes too.
 UPDATE public.processing_jobs SET input_secret_ciphertext=NULL,input_secret_nonce=NULL,input_secret_expires_at=NULL
 WHERE id IN (SELECT id FROM public.processing_jobs
  WHERE input_secret_expires_at<=now() AND input_secret_ciphertext IS NOT NULL
  ORDER BY input_secret_expires_at,id LIMIT greatest(1,least(coalesce(p_limit,100),200))
  FOR UPDATE SKIP LOCKED);
 FOR item IN
  SELECT j.id,j.document_id,j.workspace_id,d.storage_path,d.source_retention_hold
  FROM public.processing_jobs j JOIN public.documents d ON d.id=j.document_id AND d.workspace_id=j.workspace_id
  WHERE j.status<>'completed' AND j.recovery_expires_at<=now()
    AND (p_job_id IS NULL OR j.id=p_job_id)
    AND (j.lease_until IS NULL OR j.lease_until<=now())
    AND NOT EXISTS(SELECT 1 FROM public.processing_jobs active
      WHERE active.document_id=d.id AND active.status::text='processing' AND active.lease_until>now())
    AND (j.recovery_expired_at IS NULL OR
      (NOT d.source_retention_hold AND d.source_deleted_at IS NULL AND NOT EXISTS
        (SELECT 1 FROM public.statement_source_cleanup c WHERE c.document_id=d.id)))
  ORDER BY j.recovery_expires_at,j.id LIMIT greatest(1,least(coalesce(p_limit,100),200))
  FOR UPDATE OF j,d SKIP LOCKED
 LOOP
  UPDATE public.processing_jobs SET status='failed',stage='recovery_expired',recovery_expired_at=coalesce(recovery_expired_at,now()),
   error_code='recovery_window_expired',error_message='The recovery window expired. Upload a new copy to process this statement.',
   input_secret_ciphertext=NULL,input_secret_nonce=NULL,input_secret_expires_at=NULL,lease_until=NULL,worker_id=NULL
   WHERE id=item.id;
  UPDATE public.documents SET status='failed',password_required=false,error_code='recovery_window_expired',
   error_message='The recovery window expired. Upload a new copy to process this statement.' WHERE id=item.document_id;
  IF NOT item.source_retention_hold THEN
   INSERT INTO public.statement_source_cleanup(document_id,job_id,storage_path,reason)
    SELECT item.document_id,item.id,item.storage_path,'recovery_expired'
    WHERE EXISTS(SELECT 1 FROM public.documents d WHERE d.id=item.document_id AND d.source_deleted_at IS NULL)
    ON CONFLICT(document_id) DO NOTHING;
   DELETE FROM public.processing_chunks WHERE job_id=item.id;
   DELETE FROM public.processing_enrichment_batches WHERE job_id=item.id;
   DELETE FROM public.processing_partial_drafts WHERE job_id=item.id;
  END IF;
  expired:=expired+1;
 END LOOP;
 RETURN expired;
END;$$;

CREATE OR REPLACE FUNCTION public.pending_statement_source_cleanup(p_job_id uuid DEFAULT NULL)
RETURNS TABLE(document_id uuid,storage_path text) LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT c.document_id,c.storage_path FROM public.statement_source_cleanup c
 WHERE (p_job_id IS NULL OR c.job_id=p_job_id)
  AND public.source_cleanup_retry_due('bank-statements',c.storage_path)
  AND NOT EXISTS(SELECT 1 FROM public.documents d WHERE d.id=c.document_id AND d.source_retention_hold)
  AND NOT EXISTS(SELECT 1 FROM public.processing_jobs j WHERE j.document_id=c.document_id AND j.status::text='processing' AND j.lease_until>now())
 ORDER BY c.created_at,c.document_id LIMIT 100;
$$;
CREATE OR REPLACE FUNCTION public.complete_statement_source_cleanup(p_document_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target public.statement_source_cleanup;
BEGIN
 SELECT * INTO target FROM public.statement_source_cleanup WHERE document_id=p_document_id FOR UPDATE;
 IF NOT FOUND THEN RETURN true; END IF;
 IF EXISTS(SELECT 1 FROM public.documents WHERE id=p_document_id AND source_retention_hold)
    OR EXISTS(SELECT 1 FROM public.processing_jobs WHERE document_id=p_document_id AND status::text='processing' AND lease_until>now())
 THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='bank-statements' AND name=target.storage_path)
 THEN RAISE EXCEPTION 'statement_source_cleanup_not_verified'; END IF;
 UPDATE public.documents SET source_deleted_at=now() WHERE id=p_document_id;
 DELETE FROM public.source_cleanup_retries WHERE bucket='bank-statements' AND storage_path=target.storage_path;
 DELETE FROM public.statement_source_cleanup WHERE document_id=p_document_id;
 RETURN true;
END;$$;
CREATE OR REPLACE FUNCTION public.pending_orphan_statement_sources()
RETURNS TABLE(storage_path text) LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT o.name FROM storage.objects o WHERE o.bucket_id='bank-statements' AND o.created_at<now()-interval '24 hours'
 AND NOT EXISTS(SELECT 1 FROM public.documents d WHERE d.storage_path=o.name)
 AND NOT EXISTS(SELECT 1 FROM public.statement_source_cleanup c WHERE c.storage_path=o.name)
 AND public.source_cleanup_retry_due('bank-statements',o.name)
 ORDER BY o.created_at,o.id LIMIT 100;
$$;
CREATE FUNCTION public.complete_orphan_statement_cleanup(p_storage_path text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.statement_source_absent(p_storage_path) THEN RETURN false; END IF;
 DELETE FROM public.source_cleanup_retries WHERE bucket='bank-statements' AND storage_path=p_storage_path;
 RETURN true;
END;$$;
CREATE OR REPLACE FUNCTION public.pending_format_support_cleanup()
RETURNS TABLE(id uuid,storage_path text) LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT f.id,f.storage_path FROM public.format_support_uploads f
 WHERE f.source_deleted_at IS NULL AND f.upload_token_until<=now() AND (f.status='withdrawn' OR f.expires_at<=now())
 AND public.source_cleanup_retry_due('format-support',f.storage_path) ORDER BY f.expires_at,f.id LIMIT 100;
$$;
CREATE OR REPLACE FUNCTION public.complete_format_support_cleanup(p_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target public.format_support_uploads;
BEGIN
 SELECT * INTO target FROM public.format_support_uploads WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR target.source_deleted_at IS NOT NULL THEN RETURN true; END IF;
 IF target.upload_token_until>now() OR (target.status<>'withdrawn' AND target.expires_at>now()) THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='format-support' AND name=target.storage_path) THEN RETURN false; END IF;
 UPDATE public.format_support_uploads SET source_deleted_at=now(),original_filename='Source copy removed',
  source_sha256=repeat('0',64),storage_path='removed/'||id::text WHERE id=p_id;
 DELETE FROM public.source_cleanup_retries WHERE bucket='format-support' AND storage_path=target.storage_path;
 RETURN true;
END;$$;
CREATE FUNCTION public.pending_expired_export_cleanup()
RETURNS TABLE(id uuid,workspace_id uuid,format text,status text,storage_path text,expires_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT e.id,e.workspace_id,e.format::text,e.status::text,e.storage_path,e.expires_at FROM public.exports e
 WHERE e.status::text='completed' AND e.expires_at<=now() AND e.storage_path IS NOT NULL
  AND public.source_cleanup_retry_due('bankverto-exports',e.storage_path)
 ORDER BY e.expires_at,e.id LIMIT 100;
$$;
CREATE FUNCTION public.complete_expired_export_cleanup(p_id uuid,p_storage_path text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target public.exports;
BEGIN
 SELECT * INTO target FROM public.exports WHERE id=p_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='bankverto-exports' AND name=p_storage_path) THEN RETURN false; END IF;
 IF target.id IS NOT NULL AND target.storage_path IS NOT NULL THEN
  IF target.status::text<>'completed' OR target.expires_at>now() OR target.storage_path<>p_storage_path THEN RETURN false; END IF;
  UPDATE public.exports SET storage_path=NULL WHERE id=p_id;
 END IF;
 DELETE FROM public.source_cleanup_retries WHERE bucket='bankverto-exports' AND storage_path=p_storage_path;
 RETURN true;
END;$$;
CREATE FUNCTION public.source_cleanup_health()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 WITH pending AS(
  SELECT c.created_at AS due_at FROM public.statement_source_cleanup c
   WHERE NOT EXISTS(SELECT 1 FROM public.documents d WHERE d.id=c.document_id AND d.source_retention_hold)
  UNION ALL SELECT o.created_at+interval '24 hours' FROM storage.objects o
   WHERE o.bucket_id='bank-statements' AND o.created_at<now()-interval '24 hours'
    AND NOT EXISTS(SELECT 1 FROM public.documents d WHERE d.storage_path=o.name)
    AND NOT EXISTS(SELECT 1 FROM public.statement_source_cleanup c WHERE c.storage_path=o.name)
  UNION ALL SELECT expires_at FROM public.exports WHERE status::text='completed' AND expires_at<=now() AND storage_path IS NOT NULL
  UNION ALL SELECT expires_at FROM public.format_support_uploads WHERE source_deleted_at IS NULL AND (status='withdrawn' OR expires_at<=now())
 ), summary AS(SELECT count(*) AS pending_count,coalesce(greatest(0,extract(epoch FROM now()-min(due_at)))::bigint,0) AS oldest FROM pending)
 SELECT jsonb_build_object('pending_count',pending_count,'oldest_pending_age_seconds',oldest,'backlog_alert',oldest>86400,
  'retry_pending_count',(SELECT count(*) FROM public.source_cleanup_retries)) FROM summary;
$$;

CREATE OR REPLACE FUNCTION public.claim_processing_job(p_job_id uuid, p_worker_id text)
 RETURNS processing_jobs
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  j public.processing_jobs;
  d public.documents;
begin
  select *
    into j
  from public.processing_jobs
  where id = p_job_id
  for update skip locked;

  if not found then
    return null;
  end if;

  if j.status::text in ('completed','failed','awaiting_input','cancelled') then
    return j;
  end if;

  if j.next_attempt_at is not null and j.next_attempt_at > now() then
    return null;
  end if;

  if not (
    j.status = 'queued'
    or (j.status = 'processing' and j.lease_until < now())
  ) then
    return null;
  end if;

  if j.recovery_expires_at<=now() then
    perform public.expire_processing_recovery(1,j.id);
    select * into j from public.processing_jobs where id=j.id;
    return j;
  end if;

  select *
    into d
  from public.documents
  where id = j.document_id;

  if d.id is null then
    return null;
  end if;

  if d.source_sha256 is not null
     and not exists (
       select 1
       from storage.objects
       where bucket_id = 'bank-statements'
         and name = d.storage_path
     )
  then
    if d.upload_expires_at <= now() then
      update public.processing_jobs
      set status = 'failed',
          stage = 'failed',
          error_code = 'upload_incomplete',
          error_message = 'The file transfer did not complete within 24 hours',
          worker_id = null,
          lease_until = null
      where id = j.id
      returning * into j;

      update public.documents
      set status = 'failed',
          error_code = 'upload_incomplete',
          error_message = 'Choose the source file again to start a new upload'
      where id = d.id;

      return j;
    end if;

    return null;
  end if;

  if coalesce(j.attempts, 0) >= 5 then
    update public.processing_jobs
    set status = 'failed',
        stage = 'failed',
        progress = 100,
        error_code = 'max_processing_attempts',
        error_message = 'Processing retry limit reached',
        lease_until = null,
        worker_id = null,
        input_secret_ciphertext = null,
        input_secret_nonce = null,
        input_secret_expires_at = null
    where id = j.id
    returning * into j;

    update public.documents
    set status = 'failed',
        error_code = 'max_processing_attempts',
        error_message = 'Processing retry limit reached'
    where id = j.document_id;

    return j;
  end if;

  update public.documents
  set status = 'processing',
      error_code = null,
      error_message = null
  where id = d.id;

  if d.upload_request_id is not null then
    update public.ca_document_requests
    set status = 'submitted'
    where id = d.upload_request_id
      and workspace_id = d.workspace_id
      and status = 'open';
  end if;

  update public.processing_jobs
  set status = 'processing',
      next_attempt_at = null,
      stage = 'worker_claimed',
      progress = greatest(coalesce(progress, 0), 5),
      attempts = coalesce(attempts, 0) + 1,
      error_code = null,
      error_message = null,
      worker_id = p_worker_id,
      lease_until = now() + interval '6 minutes',
      started_at = coalesce(started_at, now()),
      updated_at = now()
  where id = j.id
  returning * into j;

  return j;
end;
$function$;

-- Functions remain service-only, including the hold/expiry trigger helpers.
DO $$DECLARE signature text; BEGIN
 FOREACH signature IN ARRAY ARRAY[
 'guard_processing_recovery_expiry()','guard_source_retention_hold()',
 'source_cleanup_retry_due(text,text)','record_source_cleanup_failure(text,text,text)',
 'expire_processing_recovery(integer,uuid)','pending_statement_source_cleanup(uuid)',
 'complete_statement_source_cleanup(uuid)','pending_orphan_statement_sources()',
 'complete_orphan_statement_cleanup(text)','pending_format_support_cleanup()',
 'complete_format_support_cleanup(uuid)','pending_expired_export_cleanup()',
 'complete_expired_export_cleanup(uuid,text)','source_cleanup_health()','claim_processing_job(uuid,text)'] LOOP
  EXECUTE 'REVOKE ALL ON FUNCTION public.'||signature||' FROM PUBLIC,anon,authenticated';
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.'||signature||' TO service_role';
 END LOOP;
END;$$;
COMMIT;
