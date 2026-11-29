CREATE OR REPLACE FUNCTION public.append_scene(
  p_workspace_id uuid,
  p_project_id uuid,
  p_title text,
  p_visual_prompt text,
  p_narration_text text,
  p_duration_seconds numeric,
  p_continuity_notes text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_status text;
  v_script uuid;
  v_order integer;
  v_id uuid;
  v_title text := btrim(coalesce(p_title, ''));
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501'; END IF;
  IF NOT public.has_workspace_role(p_workspace_id, ARRAY['owner','admin','editor']) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF v_title = '' OR length(v_title) > 200 THEN RAISE EXCEPTION 'invalid_title' USING ERRCODE = '22023'; END IF;
  IF p_duration_seconds IS NOT NULL AND (p_duration_seconds <= 0 OR p_duration_seconds > 600) THEN
    RAISE EXCEPTION 'invalid_duration' USING ERRCODE = '22023';
  END IF;

  SELECT status INTO v_status FROM public.projects
   WHERE id = p_project_id AND workspace_id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'project_not_found' USING ERRCODE = 'P0002'; END IF;
  IF v_status NOT IN ('draft','in_progress') THEN RAISE EXCEPTION 'project_locked' USING ERRCODE = '22023'; END IF;

  SELECT id INTO v_script FROM public.scripts
   WHERE project_id = p_project_id AND workspace_id = p_workspace_id
   ORDER BY version_number DESC LIMIT 1;

  SELECT coalesce(max(order_index), -1) + 1 INTO v_order FROM public.scenes
   WHERE project_id = p_project_id AND workspace_id = p_workspace_id;

  INSERT INTO public.scenes (workspace_id, project_id, script_id, order_index, title,
    visual_prompt, narration_text, duration_seconds, continuity_notes)
  VALUES (p_workspace_id, p_project_id, v_script, v_order, v_title,
    nullif(btrim(p_visual_prompt), ''), nullif(btrim(p_narration_text), ''),
    p_duration_seconds, nullif(btrim(p_continuity_notes), ''))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.append_scene(uuid, uuid, text, text, text, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.append_scene(uuid, uuid, text, text, text, numeric, text) TO authenticated;