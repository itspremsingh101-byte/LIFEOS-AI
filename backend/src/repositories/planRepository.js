import { getSupabaseAdmin } from '../config/supabase.js';
import { assertDb, isValidUuid, mapGoalRef, mapPlan } from './mappers.js';

async function attachGoalsToPlans(userId, planRows) {
  if (!planRows || planRows.length === 0) return [];
  const goalIds = [...new Set(planRows.map((p) => p.goal_id).filter(Boolean))];
  const goalMap = new Map();
  if (goalIds.length > 0) {
    const supabase = getSupabaseAdmin();
    const gRes = await supabase
      .from('goals')
      .select('id, title, category, priority, status')
      .eq('user_id', userId)
      .in('id', goalIds);
    for (const g of assertDb(gRes, 'Failed to populate plan goals') || []) {
      goalMap.set(g.id, mapGoalRef(g));
    }
  }
  return planRows.map((p) => mapPlan(p, p.goal_id ? goalMap.get(p.goal_id) || p.goal_id : null));
}

export async function listPlansByUser(userId, limit = 20) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('plans')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  const rows = assertDb(res, 'Failed to list plans') || [];
  return attachGoalsToPlans(userId, rows);
}

export async function findPlanById(userId, planId) {
  if (!isValidUuid(String(planId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('plans')
    .select('*')
    .eq('id', planId)
    .eq('user_id', userId)
    .maybeSingle();
  const row = assertDb(res, 'Failed to fetch plan');
  if (!row) return null;
  const [populated] = await attachGoalsToPlans(userId, [row]);
  return populated;
}

export async function findActivePlan(userId, goalId = null) {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('plans')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1);

  if (goalId && isValidUuid(String(goalId))) {
    query = query.eq('goal_id', goalId);
  }

  const res = await query.maybeSingle();
  const row = assertDb(res, 'Failed to query active plan');
  return row ? mapPlan(row) : null;
}

export async function saveVersionedPlan({
  userId,
  goalId = null,
  title,
  summary = '',
  startDate,
  endDate,
  tasks = [],
  weeklyTargets = [],
  adaptationReason = '',
}) {
  const supabase = getSupabaseAdmin();
  const validGoalId = goalId && isValidUuid(String(goalId)) ? goalId : null;
  const startIso = startDate ? new Date(startDate).toISOString() : new Date().toISOString();
  const endIso = endDate
    ? new Date(endDate).toISOString()
    : new Date(new Date(startIso).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const rpcRes = await supabase.rpc('save_versioned_plan', {
    p_user_id: userId,
    p_goal_id: validGoalId,
    p_title: title || 'Personalized Action Plan',
    p_summary: summary || '',
    p_start_date: startIso,
    p_end_date: endIso,
    p_tasks: tasks,
    p_weekly_targets: weeklyTargets,
    p_adaptation_reason: adaptationReason || '',
  });

  const saved = assertDb(rpcRes, 'Failed to save versioned plan');
  return mapPlan(saved);
}

export async function updatePlanRow(userId, planId, { title, summary, tasks, weeklyTargets, adaptationReason }) {
  if (!isValidUuid(String(planId || ''))) return null;
  const supabase = getSupabaseAdmin();

  const existingRes = await supabase
    .from('plans')
    .select('*')
    .eq('id', planId)
    .eq('user_id', userId)
    .maybeSingle();
  const existing = assertDb(existingRes, 'Failed to find plan');
  if (!existing) return null;

  const dbPatch = {
    version: (existing.version || 1) + 1,
  };
  if (title) dbPatch.title = title;
  if (summary) dbPatch.summary = summary;
  if (tasks) dbPatch.tasks = tasks;
  if (weeklyTargets) dbPatch.weekly_targets = weeklyTargets;
  if (adaptationReason) dbPatch.adaptation_reason = adaptationReason;

  const res = await supabase
    .from('plans')
    .update(dbPatch)
    .eq('id', planId)
    .eq('user_id', userId)
    .select('*')
    .single();
  return mapPlan(assertDb(res, 'Failed to update plan'));
}

export async function deletePlansByUser(userId) {
  const supabase = getSupabaseAdmin();
  assertDb(await supabase.from('plans').delete().eq('user_id', userId), 'Failed to clear plans');
}
