import { getSupabaseAdmin } from '../config/supabase.js';
import { assertDb } from './mappers.js';

export async function upsertDailyProgressSnapshot({
  userId,
  date,
  completedTasks,
  totalTasks,
  missedTasks,
  completionRate,
  streak,
}) {
  const supabase = getSupabaseAdmin();

  const existing = assertDb(
    await supabase
      .from('progress_snapshots')
      .select('id')
      .eq('user_id', userId)
      .is('goal_id', null)
      .eq('date', date)
      .maybeSingle(),
    'Failed to query daily progress snapshot'
  );

  if (existing) {
    const upd = await supabase
      .from('progress_snapshots')
      .update({
        completed_tasks: completedTasks,
        total_tasks: totalTasks,
        missed_tasks: missedTasks,
        completion_rate: completionRate,
        streak,
      })
      .eq('id', existing.id)
      .eq('user_id', userId)
      .select('*')
      .single();
    return assertDb(upd, 'Failed to update progress snapshot');
  }

  const ins = await supabase
    .from('progress_snapshots')
    .insert({
      user_id: userId,
      goal_id: null,
      date,
      completed_tasks: completedTasks,
      total_tasks: totalTasks,
      missed_tasks: missedTasks,
      completion_rate: completionRate,
      streak,
    })
    .select('*')
    .single();
  return assertDb(ins, 'Failed to insert progress snapshot');
}
