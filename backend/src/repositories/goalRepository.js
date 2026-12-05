import { getSupabaseAdmin } from '../config/supabase.js';
import { assertDb, isValidUuid, mapGoal } from './mappers.js';

export async function listGoalsByUser(userId, { status = null, limit = 100 } = {}) {
  const supabase = getSupabaseAdmin();
  let goalQuery = supabase
    .from('goals')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (status) {
    goalQuery = goalQuery.eq('status', status);
  }

  const goals = assertDb(await goalQuery, 'Failed to list goals') || [];
  if (goals.length === 0) return [];

  const goalIds = goals.map((g) => g.id);
  const msRes = await supabase
    .from('milestones')
    .select('*')
    .eq('user_id', userId)
    .in('goal_id', goalIds)
    .order('position', { ascending: true });
  const milestones = assertDb(msRes, 'Failed to load milestones') || [];

  const msByGoal = new Map();
  for (const m of milestones) {
    if (!msByGoal.has(m.goal_id)) msByGoal.set(m.goal_id, []);
    msByGoal.get(m.goal_id).push(m);
  }

  return goals.map((g) => mapGoal(g, msByGoal.get(g.id) || []));
}

export async function findGoalById(userId, goalId) {
  if (!isValidUuid(String(goalId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const gRes = await supabase
    .from('goals')
    .select('*')
    .eq('id', goalId)
    .eq('user_id', userId)
    .maybeSingle();
  const goal = assertDb(gRes, 'Failed to load goal');
  if (!goal) return null;

  const msRes = await supabase
    .from('milestones')
    .select('*')
    .eq('goal_id', goal.id)
    .eq('user_id', userId)
    .order('position', { ascending: true });
  const milestones = assertDb(msRes, 'Failed to load goal milestones') || [];

  return mapGoal(goal, milestones);
}

export async function findTopActiveGoal(userId) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('goals')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('priority', { ascending: false })
    .limit(1)
    .maybeSingle();
  const goal = assertDb(res, 'Failed to query active goal');
  return goal ? mapGoal(goal, []) : null;
}

export async function createGoalWithMilestones({
  userId,
  title,
  description = '',
  category = 'career',
  deadline = null,
  priority = 'high',
  status = 'active',
  weeklyTargetMinutes = 300,
  milestones = [],
}) {
  const supabase = getSupabaseAdmin();
  const gRes = await supabase
    .from('goals')
    .insert({
      user_id: userId,
      title,
      description,
      category,
      deadline: deadline ? new Date(deadline).toISOString() : null,
      priority,
      status,
      weekly_target_minutes: weeklyTargetMinutes,
    })
    .select('*')
    .single();
  const goal = assertDb(gRes, 'Failed to create goal');

  let insertedMilestones = [];
  if (Array.isArray(milestones) && milestones.length > 0) {
    const msPayload = milestones.map((m, idx) => ({
      goal_id: goal.id,
      user_id: userId,
      title: m.title,
      description: m.description || '',
      target_date: m.targetDate ? new Date(m.targetDate).toISOString() : null,
      completed: Boolean(m.completed),
      completed_at: m.completed ? (m.completedAt ? new Date(m.completedAt).toISOString() : new Date().toISOString()) : null,
      position: idx,
    }));
    const msRes = await supabase.from('milestones').insert(msPayload).select('*');
    insertedMilestones = assertDb(msRes, 'Failed to create milestones') || [];
  }

  return mapGoal(goal, insertedMilestones);
}

export async function updateGoalWithMilestones(userId, goalId, updates) {
  if (!isValidUuid(String(goalId || ''))) return null;
  const supabase = getSupabaseAdmin();

  const existing = await findGoalById(userId, goalId);
  if (!existing) return null;

  const dbPatch = {};
  if (updates.title !== undefined) dbPatch.title = updates.title;
  if (updates.description !== undefined) dbPatch.description = updates.description;
  if (updates.category !== undefined) dbPatch.category = updates.category;
  if (updates.deadline !== undefined) {
    dbPatch.deadline = updates.deadline ? new Date(updates.deadline).toISOString() : null;
  }
  if (updates.priority !== undefined) dbPatch.priority = updates.priority;
  if (updates.status !== undefined) dbPatch.status = updates.status;
  if (updates.weeklyTargetMinutes !== undefined) dbPatch.weekly_target_minutes = updates.weeklyTargetMinutes;

  if (Object.keys(dbPatch).length > 0) {
    const gRes = await supabase
      .from('goals')
      .update(dbPatch)
      .eq('id', goalId)
      .eq('user_id', userId)
      .select('*')
      .single();
    assertDb(gRes, 'Failed to update goal');
  }

  if (updates.milestones !== undefined) {
    await supabase.from('milestones').delete().eq('goal_id', goalId).eq('user_id', userId);
    if (updates.milestones.length > 0) {
      const msPayload = updates.milestones.map((m, idx) => ({
        ...(isValidUuid(String(m._id || m.id || '')) ? { id: m._id || m.id } : {}),
        goal_id: goalId,
        user_id: userId,
        title: m.title,
        description: m.description || '',
        target_date: m.targetDate ? new Date(m.targetDate).toISOString() : null,
        completed: Boolean(m.completed),
        completed_at: m.completed
          ? (m.completedAt ? new Date(m.completedAt).toISOString() : new Date().toISOString())
          : null,
        position: idx,
      }));
      assertDb(await supabase.from('milestones').insert(msPayload).select('*'), 'Failed to update milestones');
    }
  }

  return findGoalById(userId, goalId);
}

export async function deleteGoalRow(userId, goalId) {
  if (!isValidUuid(String(goalId || ''))) return false;
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('goals')
    .delete()
    .eq('id', goalId)
    .eq('user_id', userId)
    .select('id');
  const rows = assertDb(res, 'Failed to delete goal') || [];
  return rows.length > 0;
}
