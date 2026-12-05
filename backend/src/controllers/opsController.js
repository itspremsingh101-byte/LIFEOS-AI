import {
  listRemindersByUser,
  createReminderRow,
  updateReminderRow,
  listNotificationsByUser,
  markNotificationReadRow,
  markAllNotificationsReadByUser,
  listApprovalsByUser,
  resolveApprovalTransactional,
} from '../repositories/opsRepository.js';
import { findTaskById } from '../repositories/taskRepository.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { runScheduledAutomation, runLoginCatchup } from '../jobs/automationService.js';

// REMINDERS
export const getReminders = asyncHandler(async (req, res) => {
  const reminders = await listRemindersByUser(req.user.id, 50);
  res.status(200).json({ success: true, data: { reminders } });
});

export const createReminder = asyncHandler(async (req, res) => {
  const { taskId, title, message, scheduledAt } = req.validatedBody;
  if (taskId) {
    const ownedTask = await findTaskById(req.user.id, taskId);
    if (!ownedTask) throw new AppError('Task not found', 404, 'NOT_FOUND');
  }
  const reminder = await createReminderRow({
    userId: req.user.id,
    taskId: taskId || null,
    title,
    message: message || '',
    scheduledAt: new Date(scheduledAt),
    timezone: req.user.timezone || 'UTC',
    status: 'pending',
  });
  res.status(201).json({ success: true, data: { reminder } });
});

export const updateReminder = asyncHandler(async (req, res) => {
  const updated = await updateReminderRow(req.user.id, req.params.id, {
    status: req.validatedBody.status,
    scheduledAt: req.validatedBody.scheduledAt,
  });
  if (!updated) throw new AppError('Reminder not found', 404, 'NOT_FOUND');

  res.status(200).json({ success: true, data: { reminder: updated } });
});

// NOTIFICATIONS
export const getNotifications = asyncHandler(async (req, res) => {
  const notifications = await listNotificationsByUser(req.user.id, 60);
  const unreadCount = notifications.filter((n) => !n.read).length;

  res.status(200).json({
    success: true,
    data: { notifications, unreadCount },
  });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await markNotificationReadRow(req.user.id, req.params.id);
  if (!notification) throw new AppError('Notification not found', 404, 'NOT_FOUND');

  res.status(200).json({ success: true, data: { notification } });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await markAllNotificationsReadByUser(req.user.id);
  res.status(200).json({ success: true, data: { updated: true } });
});

// APPROVALS
export const getApprovals = asyncHandler(async (req, res) => {
  const approvals = await listApprovalsByUser(req.user.id, 30);
  res.status(200).json({ success: true, data: { approvals } });
});

export const approveAction = asyncHandler(async (req, res) => {
  const result = await resolveApprovalTransactional({
    userId: req.user.id,
    approvalId: req.params.id,
    decision: 'approve',
  });
  res.status(200).json({
    success: true,
    data: result,
  });
});

export const rejectAction = asyncHandler(async (req, res) => {
  const result = await resolveApprovalTransactional({
    userId: req.user.id,
    approvalId: req.params.id,
    decision: 'reject',
  });
  res.status(200).json({
    success: true,
    data: { approval: result.approval },
  });
});

// AUTOMATION
export const triggerAutomation = asyncHandler(async (req, res) => {
  const mode = req.body?.mode || req.query?.mode || 'all';
  const summary = await runScheduledAutomation({ mode });
  res.status(200).json({ success: true, data: summary });
});

export const triggerSelfCatchup = asyncHandler(async (req, res) => {
  const summary = await runLoginCatchup(req.user);
  res.status(200).json({ success: true, data: summary });
});
