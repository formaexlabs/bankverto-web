-- One authorized, UTC-aligned schedule per workspace. Vercel's Hobby cron
-- runs once per day. The processing backend (service role) owns dispatch
-- preparation; the web origin never stores Supabase's service key.
CREATE TABLE public.export_schedules (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL UNIQUE REFERENCES public.workspaces(id) ON DELETE CASCADE,
 requested_by uuid NOT NULL,
 client_id uuid REFERENCES public.ca_clients(id) ON DELETE SET NULL,
 format text NOT NULL CHECK(format IN ('csv','xlsx','json')),
 frequency text NOT NULL CHECK(frequency IN ('daily','weekly','monthly')),
 enabled boolean NOT NULL DEFAULT true,
 next_run_at timestamptz NOT NULL,
 last_attempt_on date,
 last_export_id uuid REFERENCES public.exports(id) ON DELETE SET NULL,
 pending_export_id uuid REFERENCES public.exports(id) ON DELETE SET NULL,
 last_error_code text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX export_schedules_due_idx ON public.export_schedules(next_run_at)
 WHERE enabled;
ALTER TABLE public.export_schedules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.export_schedules FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.export_schedules TO authenticated;
CREATE POLICY export_schedule_reader ON public.export_schedules FOR SELECT TO authenticated
 USING (requested_by=(SELECT auth.uid()) AND (
   EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=workspace_id
     AND w.workspace_type='personal' AND w.owner_id=(SELECT auth.uid())
     AND w.deleted_at IS NULL)
   OR public.is_ca_workspace_manager(workspace_id)
 ));

CREATE OR REPLACE FUNCTION public.export_schedule_next_utc(p_frequency text,p_today date)
RETURNS timestamptz LANGUAGE plpgsql IMMUTABLE SET search_path=''
AS $$
BEGIN
 IF p_frequency='daily' THEN RETURN ((p_today+1)::timestamp AT TIME ZONE 'UTC'); END IF;
 IF p_frequency='weekly' THEN RETURN ((date_trunc('week',p_today::timestamp)+interval '7 days') AT TIME ZONE 'UTC'); END IF;
 IF p_frequency='monthly' THEN RETURN ((date_trunc('month',p_today::timestamp)+interval '1 month') AT TIME ZONE 'UTC'); END IF;
 RAISE EXCEPTION 'invalid_export_frequency';
END; $$;
REVOKE ALL ON FUNCTION public.export_schedule_next_utc(text,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.export_schedule_next_utc(text,date) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.save_export_schedule(
 p_workspace uuid,p_frequency text,p_format text,p_client uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_user uuid:=(SELECT auth.uid());v_kind text;v_owner uuid;v_id uuid;v_pending uuid;
 v_feature text;v_today date:=(now() AT TIME ZONE 'UTC')::date;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'scheduled_export_access_denied'; END IF;
 SELECT workspace_type,owner_id INTO v_kind,v_owner FROM public.workspaces
 WHERE id=p_workspace AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND OR NOT (v_kind='personal' AND v_owner=v_user
 OR v_kind='ca' AND public.is_ca_workspace_manager(p_workspace)) THEN
  RAISE EXCEPTION 'scheduled_export_access_denied';
 END IF;
 IF p_frequency NOT IN ('daily','weekly','monthly') OR p_frequency IS NULL
 OR p_format NOT IN ('csv','xlsx','json') OR p_format IS NULL
 OR (v_kind='personal' AND p_client IS NOT NULL)
 OR (p_client IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM public.ca_clients c WHERE c.id=p_client AND c.workspace_id=p_workspace AND c.status='active'
 )) THEN RAISE EXCEPTION 'invalid_scheduled_export'; END IF;
 v_feature:=p_format||'_export';
 IF NOT public.has_plan_feature(v_user,p_workspace,v_feature) THEN
  RAISE EXCEPTION 'scheduled_export_feature_unavailable';
 END IF;
 SELECT pending_export_id INTO v_pending FROM public.export_schedules WHERE workspace_id=p_workspace;
 IF v_pending IS NOT NULL THEN RAISE EXCEPTION 'scheduled_export_dispatch_pending'; END IF;
 INSERT INTO public.export_schedules(workspace_id,requested_by,client_id,format,frequency,next_run_at)
 VALUES(p_workspace,v_user,p_client,p_format,p_frequency,public.export_schedule_next_utc(p_frequency,v_today))
 ON CONFLICT (workspace_id) DO UPDATE SET requested_by=excluded.requested_by,
 client_id=excluded.client_id,format=excluded.format,frequency=excluded.frequency,
 next_run_at=excluded.next_run_at,enabled=true,last_error_code=null,last_attempt_on=null,updated_at=now()
 RETURNING id INTO v_id;
 INSERT INTO public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 VALUES(p_workspace,v_user,'export_schedule_saved','export_schedule',v_id,
 jsonb_build_object('frequency',p_frequency,'format',p_format));
 RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.save_export_schedule(uuid,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_export_schedule(uuid,text,text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.disable_export_schedule(p_workspace uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_user uuid:=(SELECT auth.uid());v_schedule public.export_schedules%ROWTYPE;
BEGIN
 SELECT * INTO v_schedule FROM public.export_schedules WHERE workspace_id=p_workspace FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF v_user IS NULL OR NOT (
  EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id=p_workspace
   AND w.workspace_type='personal' AND w.owner_id=v_user AND w.deleted_at IS NULL)
  OR public.is_ca_workspace_manager(p_workspace)
 ) THEN RAISE EXCEPTION 'scheduled_export_access_denied'; END IF;
 UPDATE public.export_schedules SET enabled=false,pending_export_id=null,updated_at=now()
 WHERE id=v_schedule.id;
 INSERT INTO public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 VALUES(p_workspace,v_user,'export_schedule_disabled','export_schedule',v_schedule.id,'{}'::jsonb);
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.disable_export_schedule(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.disable_export_schedule(uuid) TO authenticated;

-- prepare_transaction_export already enforces account authorization, feature
-- entitlement, export quota, date validity, row cap and immutable snapshots.
-- Reuse it under the *stored user*, never a client-supplied user ID.
GRANT EXECUTE ON FUNCTION public.prepare_transaction_export(uuid,text,date,date,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.claim_due_export_schedule()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_item public.export_schedules%ROWTYPE;
 v_today date:=(now() AT TIME ZONE 'UTC')::date;
 v_start date;v_end date;v_export uuid;v_old_sub text;v_old_role text;
BEGIN
 IF (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'scheduled_export_service_only'; END IF;
 SELECT * INTO v_item FROM public.export_schedules
 WHERE enabled AND (pending_export_id IS NOT NULL
     OR (next_run_at<=now() AND last_attempt_on IS DISTINCT FROM v_today))
 ORDER BY (pending_export_id IS NOT NULL) DESC,next_run_at,id
 FOR UPDATE SKIP LOCKED LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','idle'); END IF;
 IF v_item.pending_export_id IS NOT NULL THEN
  RETURN jsonb_build_object('status','ready','exportId',v_item.pending_export_id);
 END IF;
 IF v_item.frequency='daily' THEN
  v_start:=v_today-1;v_end:=v_today-1;
 ELSIF v_item.frequency='weekly' THEN
  v_start:=date_trunc('week',v_today::timestamp)::date-7;
  v_end:=date_trunc('week',v_today::timestamp)::date-1;
 ELSE
  v_start:=(date_trunc('month',v_today::timestamp)-interval '1 month')::date;
  v_end:=date_trunc('month',v_today::timestamp)::date-1;
 END IF;
 UPDATE public.export_schedules SET last_attempt_on=v_today,updated_at=now()
 WHERE id=v_item.id;
 v_old_sub:=current_setting('request.jwt.claim.sub',true);
 v_old_role:=current_setting('request.jwt.claim.role',true);
 PERFORM set_config('request.jwt.claim.sub',v_item.requested_by::text,true);
 PERFORM set_config('request.jwt.claim.role','authenticated',true);
 BEGIN
  -- Do not bypass the normal user's entitlements, even from the service key.
  v_export:=public.prepare_transaction_export(v_item.workspace_id,v_item.format,v_start,v_end,v_item.client_id);
 EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('request.jwt.claim.sub',coalesce(v_old_sub,''),true);
  PERFORM set_config('request.jwt.claim.role',coalesce(v_old_role,''),true);
  UPDATE public.export_schedules SET last_error_code='snapshot_unavailable',updated_at=now()
   WHERE id=v_item.id;
  RETURN jsonb_build_object('status','skipped');
 END;
 PERFORM set_config('request.jwt.claim.sub',coalesce(v_old_sub,''),true);
 PERFORM set_config('request.jwt.claim.role',coalesce(v_old_role,''),true);
 UPDATE public.export_schedules
 SET pending_export_id=v_export,last_export_id=v_export,last_error_code=null,
 next_run_at=public.export_schedule_next_utc(v_item.frequency,v_today),updated_at=now()
 WHERE id=v_item.id;
 INSERT INTO public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 VALUES(v_item.workspace_id,v_item.requested_by,'scheduled_export_prepared','export',v_export,
 jsonb_build_object('schedule_id',v_item.id,'period_start',v_start,'period_end',v_end));
 RETURN jsonb_build_object('status','ready','exportId',v_export);
END; $$;
REVOKE ALL ON FUNCTION public.claim_due_export_schedule() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_export_schedule() TO service_role;

CREATE OR REPLACE FUNCTION public.ack_scheduled_export_dispatch(p_export uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_changed int;
BEGIN
 IF (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'scheduled_export_service_only'; END IF;
 UPDATE public.export_schedules SET pending_export_id=null,updated_at=now()
 WHERE pending_export_id=p_export;
 GET DIAGNOSTICS v_changed=ROW_COUNT;
 RETURN v_changed=1;
END; $$;
REVOKE ALL ON FUNCTION public.ack_scheduled_export_dispatch(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ack_scheduled_export_dispatch(uuid) TO service_role;
