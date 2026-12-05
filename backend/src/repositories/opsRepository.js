import { getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../utils/errors.js';
import {
  assertDb,
  isValidUuid,
  mapApproval,
  mapNotification,
  mapReminder,
} from './mappers.js';

// REMINDERS
export async function listRemindersByUser(userId, limit = 50) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('reminders')
    .select('*')
    .eq('user_id', userId)
    .order('scheduled_at', { ascending: true })
    .limit(limit);
  return (assertDb(res, 'Failed to list reminders') || []).map(mapReminder);
}

export async function findPendingReminderByDedupe(userId, dedupeKey) {
  if (!dedupeKey) return null;
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('reminders')
    .select('*')
    .eq('user_id', userId)
    .eq('dedupe_key', dedupeKey)
    .eq('status', 'pending')
    .maybeSingle();
  return mapReminder(assertDb(res, 'Failed to check reminder dedupe'));
}

export async function findDueReminders(userId, nowIso = new Date().toISOString()) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('reminders')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'pending')
    .lte('scheduled_at', nowIso)
    .order('scheduled_at', { ascending: true });
  return (assertDb(res, 'Failed to load due reminders') || []).map(mapReminder);
}

export async function createReminderRow({
  userId,
  taskId = null,
  title,
  message = '',
  scheduledAt,
  timezone = 'UTC',
  status = 'pending',
  dedupeKey = '',
}) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('reminders')
    .insert({
      user_id: userId,
      task_id: taskId && isValidUuid(String(taskId)) ? taskId : null,
      title,
      message,
      scheduled_at: new Date(scheduledAt).toISOString(),
      timezone,
      status,
      dedupe_key: dedupeKey,
    })
    .select('*')
    .single();
  return mapReminder(assertDb(res, 'Failed to create reminder'));
}

export async function updateReminderRow(userId, reminderId, updates) {
  if (!isValidUuid(String(reminderId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const dbPatch = {};
  if (updates.status !== undefined) dbPatch.status = updates.status;
  if (updates.scheduledAt !== undefined) dbPatch.scheduled_at = new Date(updates.scheduledAt).toISOString();
  if (updates.sentAt !== undefined) {
    dbPatch.sent_at = updates.sentAt ? new Date(updates.sentAt).toISOString() : null;
  }

  const res = await supabase
    .from('reminders')
    .update(dbPatch)
    .eq('id', reminderId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  return mapReminder(assertDb(res, 'Failed to update reminder'));
}

// NOTIFICATIONS
export async function listNotificationsByUser(userId, limit = 60) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  return (assertDb(res, 'Failed to list notifications') || []).map(mapNotification);
}

export async function findNotificationByDedupe(userId, dedupeKey) {
  if (!dedupeKey) return null;
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .eq('dedupe_key', dedupeKey)
    .maybeSingle();
  return mapNotification(assertDb(res, 'Failed to check notification dedupe'));
}

export async function createNotificationRow({
  userId,
  title,
  message,
  type = 'system',
  dedupeKey = '',
  metadata = null,
}) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('notifications')
    .insert({
      user_id: userId,
      title,
      message,
      type,
      dedupe_key: dedupeKey,
      metadata,
    })
    .select('*')
    .single();
  return mapNotification(assertDb(res, 'Failed to create notification'));
}

export async function markNotificationReadRow(userId, notificationId) {
  if (!isValidUuid(String(notificationId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('id', notificationId)
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  return mapNotification(assertDb(res, 'Failed to mark notification read'));
}

export async function markAllNotificationsReadByUser(userId) {
  const supabase = getSupabaseAdmin();
  assertDb(
    await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', userId)
      .eq('read', false),
    'Failed to mark notifications read'
  );
}

// APPROVALS
export async function listApprovalsByUser(userId, limit = 30) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('approvals')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  return (assertDb(res, 'Failed to list approvals') || []).map(mapApproval);
}

export async function findApprovedActionById(userId, approvalId, action) {
  if (!isValidUuid(String(approvalId || ''))) return null;
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('approvals')
    .select('*')
    .eq('id', approvalId)
    .eq('user_id', userId)
    .eq('action', action)
    .eq('status', 'approved')
    .maybeSingle();
  return mapApproval(assertDb(res, 'Failed to verify approval'));
}

export async function createApprovalRow({
  userId,
  agentRunId = null,
  action,
  description,
  payload = {},
  expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000),
}) {
  const supabase = getSupabaseAdmin();
  const res = await supabase
    .from('approvals')
    .insert({
      user_id: userId,
      agent_run_id: agentRunId && isValidUuid(String(agentRunId)) ? agentRunId : null,
      action,
      description,
      payload,
      status: 'pending',
      expires_at: new Date(expiresAt).toISOString(),
    })
    .select('*')
    .single();
  return mapApproval(assertDb(res, 'Failed to create approval'));
}

export async function resolveApprovalTransactional({ userId, approvalId, decision }) {
  if (!isValidUuid(String(approvalId || ''))) {
    throw new AppError('Approval request not found', 404, 'NOT_FOUND');
  }
  const supabase = getSupabaseAdmin();
  const rpcRes = await supabase.rpc('resolve_approval_atomic', {
    p_user_id: userId,
    p_approval_id: approvalId,
    p_decision: decision,
  });
  const data = assertDb(rpcRes, 'Failed to resolve approval');
  if (data?.error === 'NOT_FOUND') {
    throw new AppError('Approval request not found', 404, 'NOT_FOUND');
  }
  if (data?.error === 'ALREADY_RESOLVED') {
    throw new AppError(`Approval already ${data.status}`, 400, 'ALREADY_RESOLVED');
  }
  if (data?.error === 'EXPIRED') {
    throw new AppError('Approval request expired', 400, 'EXPIRED');
  }

  return {
    approval: mapApproval(data.approval),
    executionResult: data.executionResult || {},
  };
}
