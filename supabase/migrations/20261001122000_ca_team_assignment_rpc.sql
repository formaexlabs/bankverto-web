-- Keep CA team assignment writes behind the same manager boundary as member removal.

CREATE OR REPLACE FUNCTION public.assign_ca_workspace_member_client(
  p_workspace_id uuid,
  p_user_id uuid,
  p_client_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_role public.app_role;
  v_owner uuid;
  v_client_name text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_ca_workspace_manager(p_workspace_id) THEN
    RAISE EXCEPTION 'workspace_manager_required' USING ERRCODE='42501';
  END IF;

  SELECT owner_id INTO v_owner
  FROM public.workspaces
  WHERE id=p_workspace_id AND workspace_type='ca';

  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'ca_workspace_not_found' USING ERRCODE='P0002';
  END IF;

  SELECT role INTO v_role
  FROM public.workspace_members
  WHERE workspace_id=p_workspace_id AND user_id=p_user_id
  FOR UPDATE;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'member_not_found' USING ERRCODE='P0002';
  END IF;

  IF p_user_id=v_owner OR v_role='admin' THEN
    RAISE EXCEPTION 'manager_assignment_denied' USING ERRCODE='42501';
  END IF;

  IF p_client_id IS NOT NULL THEN
    SELECT name INTO v_client_name
    FROM public.ca_clients
    WHERE id=p_client_id
      AND workspace_id=p_workspace_id
      AND status='active';

    IF v_client_name IS NULL THEN
      RAISE EXCEPTION 'client_not_found' USING ERRCODE='P0002';
    END IF;
  END IF;

  UPDATE public.workspace_members
  SET client_id=p_client_id
  WHERE workspace_id=p_workspace_id
    AND user_id=p_user_id
    AND role='user';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'member_not_assignable';
  END IF;

  RETURN jsonb_build_object(
    'user_id',p_user_id,
    'client_id',p_client_id,
    'client_name',v_client_name
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.assign_ca_workspace_member_client(uuid,uuid,uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_ca_workspace_member_client(uuid,uuid,uuid)
  TO authenticated, service_role;
