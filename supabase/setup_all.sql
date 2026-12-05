-- LIFEOS AI complete Supabase setup bundle. Run as the project owner in Supabase SQL Editor.

-- This creates/updates schema objects and policies; it does not drop tables or delete rows.

-- The approval RPC contains guarded delete behavior; defining this function does not execute it.

-- BEGIN 001_initial_schema.sql
-- =============================================================================
-- LIFEOS AI — Initial PostgreSQL Schema (Supabase Migration 001)
-- =============================================================================
-- Uses built-in PostgreSQL 13+ gen_random_uuid()

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. USERS
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 80),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  automation_state JSONB NOT NULL DEFAULT '{"lastDailyRunDate":"","lastWeeklyRunWeek":"","aiUsageDate":"","aiCallsToday":0}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (lower(email));

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. USER PROFILES (1:1 with users)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  preferred_name TEXT NOT NULL DEFAULT '',
  profession_or_education TEXT NOT NULL DEFAULT '',
  daily_available_minutes INTEGER NOT NULL DEFAULT 90 CHECK (daily_available_minutes BETWEEN 15 AND 720),
  study_or_work_hours TEXT NOT NULL DEFAULT '',
  learning_style TEXT NOT NULL DEFAULT '',
  interests JSONB NOT NULL DEFAULT '[]'::jsonb,
  existing_habits JSONB NOT NULL DEFAULT '[]'::jsonb,
  limitations JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. USER PREFERENCES (1:1 with users)
CREATE TABLE IF NOT EXISTS public.user_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  notifications JSONB NOT NULL DEFAULT '{"inApp":true,"browser":false,"dailyPlan":true,"reminders":true,"missedTaskAlerts":true,"weeklyReport":true}'::jsonb,
  daily_reminder_hour INTEGER NOT NULL DEFAULT 8 CHECK (daily_reminder_hour BETWEEN 0 AND 23),
  adaptive_rescheduling BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_user_preferences_updated_at ON public.user_preferences;
CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. MEMORIES
CREATE TABLE IF NOT EXISTS public.memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('Profile','Goals','Preferences','Habits','Skills','Limitations','Achievements','Progress')),
  content TEXT NOT NULL CHECK (char_length(trim(content)) BETWEEN 2 AND 1000),
  keywords TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('onboarding','user_chat','manual','agent_extracted','system')),
  confidence DOUBLE PRECISION NOT NULL DEFAULT 0.9 CHECK (confidence >= 0 AND confidence <= 1),
  importance INTEGER NOT NULL DEFAULT 5 CHECK (importance BETWEEN 1 AND 10),
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_memories_user_cat_updated ON public.memories (user_id, category, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_memories_user_imp_updated ON public.memories (user_id, importance DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_memories_keywords_gin ON public.memories USING GIN (keywords);

DROP TRIGGER IF EXISTS trg_memories_updated_at ON public.memories;
CREATE TRIGGER trg_memories_updated_at
  BEFORE UPDATE ON public.memories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. GOALS
CREATE TABLE IF NOT EXISTS public.goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 200),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  category TEXT NOT NULL DEFAULT 'career' CHECK (category IN ('study','career','fitness','finance','productivity','personal')),
  deadline TIMESTAMPTZ NULL,
  priority TEXT NOT NULL DEFAULT 'high' CHECK (priority IN ('low','medium','high','critical')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed','archived')),
  weekly_target_minutes INTEGER NOT NULL DEFAULT 300 CHECK (weekly_target_minutes BETWEEN 30 AND 4200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_goals_user_status_priority ON public.goals (user_id, status, priority);

DROP TRIGGER IF EXISTS trg_goals_updated_at ON public.goals;
CREATE TRIGGER trg_goals_updated_at
  BEFORE UPDATE ON public.goals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. MILESTONES (normalized from goals.milestones)
CREATE TABLE IF NOT EXISTS public.milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  target_date TIMESTAMPTZ NULL,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_milestones_goal_pos ON public.milestones (goal_id, position);
CREATE INDEX IF NOT EXISTS idx_milestones_user ON public.milestones (user_id);

DROP TRIGGER IF EXISTS trg_milestones_updated_at ON public.milestones;
CREATE TRIGGER trg_milestones_updated_at
  BEFORE UPDATE ON public.milestones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. PLANS
CREATE TABLE IF NOT EXISTS public.plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal_id UUID NULL REFERENCES public.goals(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(title) <= 200),
  summary TEXT NOT NULL DEFAULT '' CHECK (char_length(summary) <= 2000),
  start_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  end_date TIMESTAMPTZ NOT NULL,
  tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
  weekly_targets JSONB NOT NULL DEFAULT '[]'::jsonb,
  adaptation_reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','superseded','completed','paused')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_plans_user_status_created ON public.plans (user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_plans_goal_status ON public.plans (goal_id, status);

DROP TRIGGER IF EXISTS trg_plans_updated_at ON public.plans;
CREATE TRIGGER trg_plans_updated_at
  BEFORE UPDATE ON public.plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. TASKS
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal_id UUID NULL REFERENCES public.goals(id) ON DELETE SET NULL,
  plan_id UUID NULL REFERENCES public.plans(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 240),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 1500),
  duration INTEGER NOT NULL DEFAULT 45 CHECK (duration BETWEEN 5 AND 600),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','critical')),
  due_date TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed','missed','rescheduled')),
  completed_at TIMESTAMPTZ NULL,
  reschedule_count INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','agent','adaptation','automation')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_due_status ON public.tasks (user_id, due_date, status);
CREATE INDEX IF NOT EXISTS idx_tasks_goal ON public.tasks (goal_id);

DROP TRIGGER IF EXISTS trg_tasks_updated_at ON public.tasks;
CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. PROGRESS SNAPSHOTS
CREATE TABLE IF NOT EXISTS public.progress_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal_id UUID NULL REFERENCES public.goals(id) ON DELETE SET NULL,
  date TEXT NOT NULL,
  completed_tasks INTEGER NOT NULL DEFAULT 0,
  total_tasks INTEGER NOT NULL DEFAULT 0,
  missed_tasks INTEGER NOT NULL DEFAULT 0,
  completion_rate INTEGER NOT NULL DEFAULT 0 CHECK (completion_rate BETWEEN 0 AND 100),
  streak INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_progress_user_date_overall
  ON public.progress_snapshots (user_id, date)
  WHERE goal_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_progress_user_goal_date
  ON public.progress_snapshots (user_id, goal_id, date);

DROP TRIGGER IF EXISTS trg_progress_snapshots_updated_at ON public.progress_snapshots;
CREATE TRIGGER trg_progress_snapshots_updated_at
  BEFORE UPDATE ON public.progress_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 10. AGENT RUNS
CREATE TABLE IF NOT EXISTS public.agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  request TEXT NOT NULL CHECK (char_length(request) <= 2000),
  request_hash TEXT NOT NULL DEFAULT '',
  intent TEXT NOT NULL DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','awaiting_approval','completed','failed')),
  planning_summary TEXT NOT NULL DEFAULT '',
  agents_selected JSONB NOT NULL DEFAULT '[]'::jsonb,
  tools_used JSONB NOT NULL DEFAULT '[]'::jsonb,
  result JSONB NULL,
  error TEXT NOT NULL DEFAULT '',
  used_fallback BOOLEAN NOT NULL DEFAULT FALSE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_runs_user_started ON public.agent_runs (user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_runs_dedupe ON public.agent_runs (user_id, request_hash, started_at DESC);

DROP TRIGGER IF EXISTS trg_agent_runs_updated_at ON public.agent_runs;
CREATE TRIGGER trg_agent_runs_updated_at
  BEFORE UPDATE ON public.agent_runs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. AGENT EVENTS (normalized execution trace steps / SSE events)
CREATE TABLE IF NOT EXISTS public.agent_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_run_id UUID NOT NULL REFERENCES public.agent_runs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  step_number INTEGER NOT NULL,
  phase TEXT NOT NULL,
  agent TEXT NOT NULL DEFAULT 'Orchestrator',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('info','running','success','warning','error')),
  duration_ms INTEGER NOT NULL DEFAULT 0,
  payload JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_events_run_step ON public.agent_events (agent_run_id, step_number ASC);
CREATE INDEX IF NOT EXISTS idx_agent_events_user ON public.agent_events (user_id, created_at DESC);

-- 12. REMINDERS
CREATE TABLE IF NOT EXISTS public.reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  task_id UUID NULL REFERENCES public.tasks(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(title) <= 200),
  message TEXT NOT NULL DEFAULT '' CHECK (char_length(message) <= 500),
  scheduled_at TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','dismissed','cancelled')),
  sent_at TIMESTAMPTZ NULL,
  dedupe_key TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reminders_user_status_sched ON public.reminders (user_id, status, scheduled_at ASC);
CREATE INDEX IF NOT EXISTS idx_reminders_dedupe ON public.reminders (user_id, dedupe_key);

DROP TRIGGER IF EXISTS trg_reminders_updated_at ON public.reminders;
CREATE TRIGGER trg_reminders_updated_at
  BEFORE UPDATE ON public.reminders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 13. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) <= 200),
  message TEXT NOT NULL CHECK (char_length(message) <= 1000),
  type TEXT NOT NULL DEFAULT 'system' CHECK (type IN ('daily_plan','reminder','missed_task','weekly_report','milestone','adaptation','approval','system')),
  read BOOLEAN NOT NULL DEFAULT FALSE,
  dedupe_key TEXT NOT NULL DEFAULT '',
  metadata JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created ON public.notifications (user_id, read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_dedupe ON public.notifications (user_id, dedupe_key);

DROP TRIGGER IF EXISTS trg_notifications_updated_at ON public.notifications;
CREATE TRIGGER trg_notifications_updated_at
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 14. APPROVALS
CREATE TABLE IF NOT EXISTS public.approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  agent_run_id UUID NULL REFERENCES public.agent_runs(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  description TEXT NOT NULL CHECK (char_length(description) <= 500),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  resolved_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approvals_user_status_created ON public.approvals (user_id, status, created_at DESC);

DROP TRIGGER IF EXISTS trg_approvals_updated_at ON public.approvals;
CREATE TRIGGER trg_approvals_updated_at
  BEFORE UPDATE ON public.approvals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- END 001_initial_schema.sql

-- BEGIN 002_rls_policies.sql
-- =============================================================================
-- LIFEOS AI — Row Level Security (RLS) Policies (Supabase Migration 002)
-- =============================================================================

-- Resolves the authenticated user UUID from Supabase JWT claims (`sub`)
-- Works both in Supabase (PostgREST / auth.jwt()) and standalone PostgreSQL tests.
CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS UUID AS $$
DECLARE
  sub_claim TEXT;
BEGIN
  sub_claim := NULLIF(current_setting('request.jwt.claim.sub', true), '');
  IF sub_claim IS NULL THEN
    BEGIN
      sub_claim := NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '');
    EXCEPTION WHEN OTHERS THEN
      sub_claim := NULL;
    END;
  END IF;

  IF sub_claim IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN sub_claim::uuid;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- Enable RLS across all 14 tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.progress_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approvals ENABLE ROW LEVEL SECURITY;

-- USERS: user can only read/update their own row
DROP POLICY IF EXISTS users_select_own ON public.users;
CREATE POLICY users_select_own ON public.users
  FOR SELECT USING (id = public.current_app_user_id());

DROP POLICY IF EXISTS users_update_own ON public.users;
CREATE POLICY users_update_own ON public.users
  FOR UPDATE USING (id = public.current_app_user_id())
  WITH CHECK (id = public.current_app_user_id());

-- USER PROFILES
DROP POLICY IF EXISTS user_profiles_isolation ON public.user_profiles;
CREATE POLICY user_profiles_isolation ON public.user_profiles
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- USER PREFERENCES
DROP POLICY IF EXISTS user_preferences_isolation ON public.user_preferences;
CREATE POLICY user_preferences_isolation ON public.user_preferences
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- MEMORIES
DROP POLICY IF EXISTS memories_isolation ON public.memories;
CREATE POLICY memories_isolation ON public.memories
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- GOALS
DROP POLICY IF EXISTS goals_isolation ON public.goals;
CREATE POLICY goals_isolation ON public.goals
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- MILESTONES
DROP POLICY IF EXISTS milestones_isolation ON public.milestones;
CREATE POLICY milestones_isolation ON public.milestones
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- PLANS
DROP POLICY IF EXISTS plans_isolation ON public.plans;
CREATE POLICY plans_isolation ON public.plans
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- TASKS
DROP POLICY IF EXISTS tasks_isolation ON public.tasks;
CREATE POLICY tasks_isolation ON public.tasks
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- PROGRESS SNAPSHOTS
DROP POLICY IF EXISTS progress_snapshots_isolation ON public.progress_snapshots;
CREATE POLICY progress_snapshots_isolation ON public.progress_snapshots
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- AGENT RUNS
DROP POLICY IF EXISTS agent_runs_isolation ON public.agent_runs;
CREATE POLICY agent_runs_isolation ON public.agent_runs
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- AGENT EVENTS
DROP POLICY IF EXISTS agent_events_isolation ON public.agent_events;
CREATE POLICY agent_events_isolation ON public.agent_events
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- REMINDERS
DROP POLICY IF EXISTS reminders_isolation ON public.reminders;
CREATE POLICY reminders_isolation ON public.reminders
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- NOTIFICATIONS
DROP POLICY IF EXISTS notifications_isolation ON public.notifications;
CREATE POLICY notifications_isolation ON public.notifications
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- APPROVALS
DROP POLICY IF EXISTS approvals_isolation ON public.approvals;
CREATE POLICY approvals_isolation ON public.approvals
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- END 002_rls_policies.sql

-- BEGIN 003_transactions_rpc.sql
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

-- END 003_transactions_rpc.sql

NOTIFY pgrst, 'reload schema';

-- Expected: all 14 names below return true.
WITH expected(table_name) AS (VALUES ('users'),('user_profiles'),('user_preferences'),('memories'),('goals'),('milestones'),('plans'),('tasks'),('progress_snapshots'),('agent_runs'),('agent_events'),('reminders'),('notifications'),('approvals'))
SELECT table_name, to_regclass('public.' || table_name) IS NOT NULL AS table_exists FROM expected ORDER BY table_name;

-- Expected: 14 rows, each rls_enabled = true.
SELECT tablename, rowsecurity AS rls_enabled FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('users','user_profiles','user_preferences','memories','goals','milestones','plans','tasks','progress_snapshots','agent_runs','agent_events','reminders','notifications','approvals') ORDER BY tablename;

-- Expected: anon/authenticated = false; service_role = true for both functions.
SELECT has_function_privilege('anon', 'public.save_versioned_plan(uuid,uuid,text,text,timestamptz,timestamptz,jsonb,jsonb,text)', 'EXECUTE') AS anon_can_save_plan, has_function_privilege('authenticated', 'public.save_versioned_plan(uuid,uuid,text,text,timestamptz,timestamptz,jsonb,jsonb,text)', 'EXECUTE') AS authenticated_can_save_plan, has_function_privilege('service_role', 'public.save_versioned_plan(uuid,uuid,text,text,timestamptz,timestamptz,jsonb,jsonb,text)', 'EXECUTE') AS service_role_can_save_plan, has_function_privilege('anon', 'public.resolve_approval_atomic(uuid,uuid,text)', 'EXECUTE') AS anon_can_resolve_approval, has_function_privilege('authenticated', 'public.resolve_approval_atomic(uuid,uuid,text)', 'EXECUTE') AS authenticated_can_resolve_approval, has_function_privilege('service_role', 'public.resolve_approval_atomic(uuid,uuid,text)', 'EXECUTE') AS service_role_can_resolve_approval;