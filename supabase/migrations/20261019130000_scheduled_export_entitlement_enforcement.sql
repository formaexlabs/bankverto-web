-- Enforce advertised scheduled-export access when saving and when preparing each new period.
-- Existing manual exports, purchased plans, payments and user records are untouched.

CREATE OR REPLACE FUNCTION public.save_export_schedule(p_workspace uuid, p_frequency text, p_format text, p_client uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 IF NOT public.has_plan_feature(v_user,p_workspace,'scheduled_exports')
 OR NOT public.has_plan_feature(v_user,p_workspace,v_feature) THEN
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
END; $function$
;

CREATE OR REPLACE FUNCTION public.claim_due_export_schedule()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  IF NOT public.has_plan_feature(v_item.requested_by,v_item.workspace_id,'scheduled_exports') THEN
   RAISE EXCEPTION 'scheduled_export_feature_unavailable';
  END IF;
  v_export:=public.prepare_transaction_export(v_item.workspace_id,v_item.format,v_start,v_end,v_item.client_id);
 EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('request.jwt.claim.sub',coalesce(v_old_sub,''),true);
  PERFORM set_config('request.jwt.claim.role',coalesce(v_old_role,''),true);
  UPDATE public.export_schedules SET last_error_code=CASE WHEN SQLERRM='scheduled_export_feature_unavailable' THEN 'feature_unavailable' ELSE 'snapshot_unavailable' END,
   enabled=CASE WHEN SQLERRM='scheduled_export_feature_unavailable' THEN false ELSE enabled END,updated_at=now()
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
END; $function$
;

REVOKE ALL ON FUNCTION public.save_export_schedule(uuid,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_export_schedule(uuid,text,text,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.claim_due_export_schedule() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_export_schedule() TO service_role;

