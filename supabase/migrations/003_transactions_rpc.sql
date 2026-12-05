-- =============================================================================
-- LIFEOS AI — Transactional PostgreSQL Functions (Supabase Migration 003)
-- =============================================================================

-- Atomically supersede previous active plan for a goal and save the new version
CREATE OR REPLACE FUNCTION public.save_versioned_plan(
  p_user_id UUID,
  p_goal_id UUID,
  p_title TEXT,
  p_summary TEXT,
  p_start_date TIMESTAMPTZ,
  p_end_date TIMESTAMPTZ,
  p_tasks JSONB,
  p_weekly_targets JSONB,
  p_adaptation_reason TEXT DEFAULT ''
)
RETURNS public.plans AS $$
DECLARE
  v_next_version INTEGER := 1;
  v_plan public.plans;
BEGIN
  IF p_goal_id IS NOT NULL THEN
    SELECT COALESCE(MAX(version), 0) + 1
      INTO v_next_version
      FROM public.plans
      WHERE user_id = p_user_id AND goal_id = p_goal_id AND status = 'active';

    UPDATE public.plans
       SET status = 'superseded'
     WHERE user_id = p_user_id AND goal_id = p_goal_id AND status = 'active';
  END IF;

  INSERT INTO public.plans (
    user_id, goal_id, title, summary, start_date, end_date,
    tasks, weekly_targets, adaptation_reason, status, version
  )
  VALUES (
    p_user_id, p_goal_id, p_title, COALESCE(p_summary, ''), p_start_date, p_end_date,
    COALESCE(p_tasks, '[]'::jsonb), COALESCE(p_weekly_targets, '[]'::jsonb),
    COALESCE(p_adaptation_reason, ''), 'active', v_next_version
  )
  RETURNING * INTO v_plan;

  RETURN v_plan;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

-- Atomically resolve a pending approval and execute its approved side-effect
CREATE OR REPLACE FUNCTION public.resolve_approval_atomic(
  p_user_id UUID,
  p_approval_id UUID,
  p_decision TEXT
)
RETURNS JSONB AS $$
DECLARE
  v_approval public.approvals;
  v_deleted_count INTEGER := 0;
  v_exec_result JSONB := '{}'::jsonb;
  v_goal_id UUID;
  v_next_step INTEGER := 1;
  v_reply TEXT;
BEGIN
  SELECT * INTO v_approval
    FROM public.approvals
    WHERE id = p_approval_id AND user_id = p_user_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'NOT_FOUND');
  END IF;

  IF v_approval.status <> 'pending' THEN
    RETURN jsonb_build_object('error', 'ALREADY_RESOLVED', 'status', v_approval.status);
  END IF;

  IF p_decision = 'approve' AND v_approval.expires_at < NOW() THEN
    UPDATE public.approvals SET status = 'expired' WHERE id = v_approval.id;
    RETURN jsonb_build_object('error', 'EXPIRED');
  END IF;

  IF p_decision = 'approve' THEN
    IF v_approval.action = 'delete_all_memories' THEN
      DELETE FROM public.memories WHERE user_id = p_user_id;
      GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
      v_exec_result := jsonb_build_object('deletedMemories', v_deleted_count);
    ELSIF v_approval.action = 'delete_important_goal' AND NULLIF(v_approval.payload->>'goalId', '') IS NOT NULL THEN
      v_goal_id := (v_approval.payload->>'goalId')::uuid;
      DELETE FROM public.goals WHERE id = v_goal_id AND user_id = p_user_id;
      GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
      v_exec_result := jsonb_build_object('deletedGoals', v_deleted_count);
    ELSE
      v_exec_result := jsonb_build_object(
        'acknowledged', true,
        'note', format('Approved action "%s"', v_approval.action)
      );
    END IF;

    UPDATE public.approvals
       SET status = 'approved', resolved_at = NOW()
     WHERE id = v_approval.id
     RETURNING * INTO v_approval;

    INSERT INTO public.notifications (user_id, title, message, type)
    VALUES (
      p_user_id,
      'Approved Action Executed',
      'Executed approved action: ' || v_approval.description,
      'approval'
    );

    v_reply := format('Approved and executed "%s".', v_approval.action);
  ELSE
    UPDATE public.approvals
       SET status = 'rejected', resolved_at = NOW()
     WHERE id = v_approval.id
     RETURNING * INTO v_approval;

    v_reply := format('Action "%s" was rejected by user. Data preserved safely.', v_approval.action);
  END IF;

  IF v_approval.agent_run_id IS NOT NULL THEN
    SELECT COALESCE(MAX(step_number), 0) + 1
      INTO v_next_step
      FROM public.agent_events
      WHERE agent_run_id = v_approval.agent_run_id;

    INSERT INTO public.agent_events (agent_run_id, user_id, step_number, phase, agent, message, status, duration_ms)
    VALUES (
      v_approval.agent_run_id,
      p_user_id,
      v_next_step,
      CASE WHEN p_decision = 'approve' THEN 'approval_resolved' ELSE 'approval_rejected' END,
      'Execution Agent',
      CASE
        WHEN p_decision = 'approve' THEN format('Human approved "%s". Execution completed.', v_approval.action)
        ELSE format('Human rejected "%s". No destructive changes applied.', v_approval.action)
      END,
      CASE WHEN p_decision = 'approve' THEN 'success' ELSE 'warning' END,
      0
    );

    UPDATE public.agent_runs
       SET status = 'completed',
           completed_at = NOW(),
           result = COALESCE(result, '{}'::jsonb) || jsonb_build_object(
             'reply', v_reply,
             'executionResult', v_exec_result,
             'requiresApproval', false
           )
     WHERE id = v_approval.agent_run_id AND user_id = p_user_id;
  END IF;

  RETURN jsonb_build_object(
    'approval', to_jsonb(v_approval),
    'executionResult', v_exec_result
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;


-- These RPCs accept user IDs as parameters and run with their owner privileges.
-- Keep them off PostgREST public roles; the backend invokes them with its server-only service role key.
REVOKE ALL PRIVILEGES ON FUNCTION public.save_versioned_plan(UUID, UUID, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, JSONB, JSONB, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON FUNCTION public.resolve_approval_atomic(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_versioned_plan(UUID, UUID, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, JSONB, JSONB, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.resolve_approval_atomic(UUID, UUID, TEXT) TO service_role;
