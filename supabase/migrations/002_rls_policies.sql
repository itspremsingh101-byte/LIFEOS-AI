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
