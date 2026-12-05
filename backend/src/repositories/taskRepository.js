import { getSupabaseAdmin } from '../config/supabase.js';
import { assertDb, isValidUuid, mapGoalRef, mapTask } from './mappers.js';

async function attachGoalsToTasks(userId, taskRows) {
  if (!taskRows || taskRows.length === 0) return [];
  const goalIds = [...new Set(taskRows.map((t) => t.goal_id).filter(Boolean))];
  const goalMap = new Map();
  if (goalIds.length > 0) {
    const supabase = getSupabaseAdmin();
    const gRes = await supabase
      .from('goals')
      .select('id, title, category, priority, status')
      .eq('user_id', userId)
      .in('id', goalIds);
    for (const g of assertDb(gRes, 'Failed to populate task goals') || []) {
      goalMap.set(g.id, mapGoalRef(g));
    }
  }
  return taskRows.map((t) => mapTask(t, t.goal_id ? goalMap.get(t.goal_id) || t.goal_id : null));
}

export async function listTasksByUser(userId, { status, goalId, date, limit = 150, populateGoal = true } = {}) {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('tasks')
    .select('*')
    .eq('user_id', userId)
    .order('due_date', { ascending: true })
    .order('priority', { ascending: false })
    .limit(limit);

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }
  if (goalId) {
    if (!isValidUuid(String(goalId))) return [];
    query = query.eq('goal_id', goalId);
  }
  if (date) {
    const start = new Date(`${date}T00:00:00.000Z`);
    const end = new Date(`${date}T23:59:59.999Z`);
    if (!Number.isNaN(start.getTime())) {
      query = query.gte('due_date', start.toISOString()).lte('due_date', end.toISOString());
    }
  }

  const rows = assertDb(await query, 'Failed to list tasks') || [];
  return populateGoal ? attachGoalsToTasks(userId, rows) : rows.map((r) => mapTask(r));
}

export async function findTaskById(userId, taskId) {
  if (!isValidUuid(String(taskId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .eq('user_id', userId)
    .maybeSingle();
  const row = assertDb(res, 'Failed to query task');
  return row ? mapTask(row) : null;
}

export async function listTasksInDateRange(userId, startIso, endIso) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', userId)
    .gte('due_date', startIso)
    .lte('due_date', endIso);
  return (assertDb(res, 'Failed to query tasks in date range') || []).map((r) => mapTask(r));
}

export async function findOverdueTasksForAdaptation(userId, cutoffIso, limit = 12) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', userId)
    .in('status', ['pending', 'in_progress', 'missed', 'rescheduled'])
    .lt('due_date', cutoffIso)
    .order('priority', { ascending: false })
    .order('due_date', { ascending: true })
    .limit(limit);
  return (assertDb(res, 'Failed to query overdue tasks') || []).map((r) => mapTask(r));
}

export async function findUpcomingPendingTasks(userId, fromIso, limit = 6) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'pending')
    .gte('due_date', fromIso)
    .order('due_date', { ascending: true })
    .limit(limit);
  return (assertDb(res, 'Failed to query upcoming tasks') || []).map((r) => mapTask(r));
}

export async function createTaskRow({
  userId,
  goalId = null,
  planId = null,
  title,
  description = '',
  duration = 45,
  priority = 'medium',
  dueDate = new Date(),
  status = 'pending',
  completedAt = null,
  source = 'manual',
}) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('tasks')
    .insert({
      user_id: userId,
      goal_id: goalId && isValidUuid(String(goalId)) ? goalId : null,
      plan_id: planId && isValidUuid(String(planId)) ? planId : null,
      title,
      description,
      duration,
      priority,
      due_date: new Date(dueDate).toISOString(),
      status,
      completed_at: completedAt ? new Date(completedAt).toISOString() : null,
      source,
    })
    .select('*')
    .single();
  return mapTask(assertDb(res, 'Failed to create task'));
}

export async function createTasksBatch(userId, items) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const supabase = getSupabaseAdmin();
  const docs = items.map((t) => ({
    user_id: userId,
    goal_id: t.goalId && isValidUuid(String(t.goalId)) ? t.goalId : null,
    plan_id: t.planId && isValidUuid(String(t.planId)) ? t.planId : null,
    title: t.title,
    description: t.description || '',
    duration: t.duration || 45,
    priority: t.priority || 'medium',
    due_date: t.dueDate ? new Date(t.dueDate).toISOString() : new Date().toISOString(),
    status: t.status || 'pending',
    completed_at: t.completedAt ? new Date(t.completedAt).toISOString() : null,
    source: t.source || 'agent',
  }));
  const res = await supabase.from('tasks').insert(docs).select('*');
  return (assertDb(res, 'Failed to batch-create tasks') || []).map((r) => mapTask(r));
}

export async function updateTaskRow(userId, taskId, updates) {
  if (!isValidUuid(String(taskId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const dbPatch = {};
  if (updates.title !== undefined) dbPatch.title = updates.title;
  if (updates.description !== undefined) dbPatch.description = updates.description;
  if (updates.duration !== undefined) dbPatch.duration = updates.duration;
  if (updates.priority !== undefined) dbPatch.priority = updates.priority;
  if (updates.dueDate !== undefined) dbPatch.due_date = new Date(updates.dueDate).toISOString();
  if (updates.status !== undefined) dbPatch.status = updates.status;
  if (updates.completedAt !== undefined) {
    dbPatch.completed_at = updates.completedAt ? new Date(updates.completedAt).toISOString() : null;
  }
  if (updates.rescheduleCount !== undefined) dbPatch.reschedule_count = updates.rescheduleCount;
  if (updates.source !== undefined) dbPatch.source = updates.source;

  const res = await supabase
    .from('tasks')
    .update(dbPatch)
    .eq('id', taskId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  const row = assertDb(res, 'Failed to update task');
  return row ? mapTask(row) : null;
}

export async function deleteTaskRow(userId, taskId) {
  if (!isValidUuid(String(taskId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('tasks')
    .delete()
    .eq('id', taskId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  const row = assertDb(res, 'Failed to delete task');
  return row ? mapTask(row) : null;
}

export async function markPastDueTasksMissed(userId, cutoffIso) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('tasks')
    .update({ status: 'missed' })
    .eq('user_id', userId)
    .in('status', ['pending', 'in_progress', 'rescheduled'])
    .lt('due_date', cutoffIso)
    .select('id');
  const rows = assertDb(res, 'Failed to flag missed tasks') || [];
  return rows.length;
}
