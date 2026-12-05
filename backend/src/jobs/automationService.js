import cron from 'node-cron';
import { listAllUsers, updateUserAutomationState } from '../repositories/userRepository.js';
import { findTopActiveGoal } from '../repositories/goalRepository.js';
import {
  listTasksInDateRange,
  createTaskRow,
  markPastDueTasksMissed,
} from '../repositories/taskRepository.js';
import {
  findDueReminders,
  updateReminderRow,
  findNotificationByDedupe,
  createNotificationRow,
} from '../repositories/opsRepository.js';
import { computeUserProgress, recordDailyProgressSnapshot } from '../services/progressService.js';
import { addDaysToDateKey, dateAtLocalTimeInTimezone, endOfDayInTimezone, getDateKeyInTimezone, startOfDayInTimezone } from '../utils/dateTime.js';
import { adaptUserPlanAndTasks } from '../agents/adaptationAgent.js';
import { executeToolWithRetry } from '../tools/toolRegistry.js';

export function getLocalDateKey(date = new Date(), timezone = 'UTC') {
  return getDateKeyInTimezone(date, timezone);
}

export function getIsoWeekKey(date = new Date(), timezone = 'UTC') {
  const localKey = getLocalDateKey(date, timezone);
  const [year, month, day] = localKey.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

async function createDedupedNotification({ userId, title, message, type, dedupeKey }) {
  if (dedupeKey) {
    const exists = await findNotificationByDedupe(userId, dedupeKey);
    if (exists) return { created: false, notification: exists };
  }
  const notification = await createNotificationRow({
    userId,
    title,
    message,
    type,
    dedupeKey: dedupeKey || '',
  });
  return { created: true, notification };
}

export async function runDailyAutomationForUser(user) {
  const userId = user.id || user._id;
  const now = new Date();
  const dateKey = getLocalDateKey(now, user.timezone || 'UTC');

  if (user.automationState?.lastDailyRunDate === dateKey) {
    return { skipped: true, reason: 'already_ran_today', dateKey };
  }

  const timezone = user.timezone || 'UTC';
  const todayStart = startOfDayInTimezone(now, timezone);
  const todayEnd = endOfDayInTimezone(now, timezone);

  // 1. Mark pending/rescheduled tasks from before the previous local day as missed
  const pastDueCutoff = startOfDayInTimezone(new Date(todayStart.getTime() - 1), timezone);
  const missedMarked = await markPastDueTasksMissed(userId, pastDueCutoff.toISOString());

  // 2. Check today's tasks; if none exist and user has an active goal, create a focused today task
  let todayTasks = await listTasksInDateRange(
    userId,
    todayStart.toISOString(),
    todayEnd.toISOString()
  );

  let generatedTask = null;
  if (todayTasks.length === 0) {
    const activeGoal = await findTopActiveGoal(userId);
    if (activeGoal) {
      const duration = Math.min(60, user.profile?.dailyAvailableMinutes || 45);
      let scheduledDate = dateAtLocalTimeInTimezone(dateKey, 18, 0, timezone);
      if (scheduledDate <= now) scheduledDate = dateAtLocalTimeInTimezone(addDaysToDateKey(dateKey, 1), 18, 0, timezone);
      generatedTask = await createTaskRow({
        userId,
        goalId: activeGoal.id,
        title: `Daily focus block: ${activeGoal.title.slice(0, 120)}`,
        description: 'Auto-scheduled by LIFEOS daily planner to keep momentum alive.',
        duration,
        priority: activeGoal.priority || 'medium',
        dueDate: scheduledDate,
        status: 'pending',
        source: 'automation',
      });
      todayTasks = [generatedTask];
    }
  }

  // 3. Process due reminders
  const dueReminders = await findDueReminders(userId, now.toISOString());

  let remindersFired = 0;
  for (const rem of dueReminders) {
    await updateReminderRow(userId, rem.id, { status: 'sent', sentAt: now });
    await createDedupedNotification({
      userId,
      title: `Reminder: ${rem.title}`,
      message: rem.message || 'Scheduled task reminder from LIFEOS AI.',
      type: 'reminder',
      dedupeKey: `rem_${rem.id}`,
    });
    remindersFired += 1;
  }

  // 4. Send missed task alert if applicable
  const prefs = user.preferences?.notifications || {};
  if (missedMarked > 0 && prefs.missedTaskAlerts !== false) {
    await createDedupedNotification({
      userId,
      title: 'Missed Tasks Detected',
      message: `${missedMarked} overdue task(s) were flagged as missed. Open Daily Planner or run Adaptation Agent to rebalance.`,
      type: 'missed_task',
      dedupeKey: `missed_${userId}_${dateKey}`,
    });
  }

  // 5. Daily plan notification
  if (prefs.dailyPlan !== false) {
    await createDedupedNotification({
      userId,
      title: 'Today’s LIFEOS Plan Ready',
      message:
        todayTasks.length > 0
          ? `You have ${todayTasks.length} task(s) scheduled for today.`
          : 'No tasks scheduled yet for today. Ask LIFEOS AI to plan your next milestone.',
      type: 'daily_plan',
      dedupeKey: `daily_${userId}_${dateKey}`,
    });
  }

  await recordDailyProgressSnapshot({ userId, timezone });

  const nextState = {
    ...(user.automationState || {}),
    lastDailyRunDate: dateKey,
  };
  user.automationState = nextState;
  await updateUserAutomationState(userId, nextState);

  return {
    skipped: false,
    dateKey,
    todayTasksCount: todayTasks.length,
    autoGeneratedTask: Boolean(generatedTask),
    missedMarked,
    remindersFired,
  };
}

export async function runWeeklyAutomationForUser(user) {
  const userId = user.id || user._id;
  const now = new Date();
  const timezone = user.timezone || 'UTC';
  const weekKey = getIsoWeekKey(now, timezone);

  if (user.automationState?.lastWeeklyRunWeek === weekKey) {
    return { skipped: true, reason: 'already_ran_this_week', weekKey };
  }

  const stats = await computeUserProgress({ userId, days: 14, timezone });
  let adapted = null;

  if (
    (stats.decliningTrend || stats.overdueCount >= 2 || stats.missedCount >= 2) &&
    user.preferences?.adaptiveRescheduling !== false
  ) {
    const runTool = (toolName, input) =>
      executeToolWithRetry({
        toolName,
        input,
        context: { userId, timezone },
      });

    adapted = await adaptUserPlanAndTasks({
      user,
      progressStats: stats,
      memories: [],
      runTool,
      reasonHint: 'Weekly autonomous adaptation review',
    });
  }

  if (user.preferences?.notifications?.weeklyReport !== false) {
    await createDedupedNotification({
      userId,
      title: `Weekly Evolution Report (${weekKey})`,
      message: `Weekly completion: ${stats.weeklyComparison.thisWeekRate}%. Streak: ${stats.currentStreak} day(s).${
        adapted ? ` Adapted ${adapted.rescheduledCount} overdue task(s).` : ''
      }`,
      type: 'weekly_report',
      dedupeKey: `weekly_${userId}_${weekKey}`,
    });
  }

  const nextState = {
    ...(user.automationState || {}),
    lastWeeklyRunWeek: weekKey,
  };
  user.automationState = nextState;
  await updateUserAutomationState(userId, nextState);

  return {
    skipped: false,
    weekKey,
    weeklyRate: stats.weeklyComparison.thisWeekRate,
    adaptedTasks: adapted?.rescheduledCount || 0,
  };
}

export async function runLoginCatchup(user) {
  const daily = await runDailyAutomationForUser(user);
  const weekly = await runWeeklyAutomationForUser(user);
  return { daily, weekly };
}

async function runWithRecovery(label, fn, retries = 1) {
  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return { ok: true, data: await fn(), attempts: attempt + 1 };
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    }
  }
  console.error(`[LIFEOS AI] Automation failure (${label}):`, lastError?.message || lastError);
  return { ok: false, error: lastError?.message || 'Automation job failed' };
}

export async function runScheduledAutomation({ mode = 'all' } = {}) {
  const users = await listAllUsers(500);
  const results = [];
  let failedUsers = 0;

  for (const user of users) {
    const userId = String(user.id);
    const entry = { userId };

    if (mode === 'all' || mode === 'daily') {
      const dailyOutcome = await runWithRecovery(
        `daily:${userId}`,
        () => runDailyAutomationForUser(user),
        1
      );
      if (dailyOutcome.ok) {
        entry.daily = dailyOutcome.data;
      } else {
        entry.daily = { skipped: false, error: dailyOutcome.error };
        failedUsers += 1;
      }
    }

    if (mode === 'all' || mode === 'weekly') {
      const localDate = getLocalDateKey(new Date(), timezone);
      const dayOfWeek = new Date(localDate + 'T00:00:00Z').getUTCDay();
      if (mode === 'weekly' || dayOfWeek === 0 || !user.automationState?.lastWeeklyRunWeek) {
        const weeklyOutcome = await runWithRecovery(
          `weekly:${userId}`,
          () => runWeeklyAutomationForUser(user),
          1
        );
        if (weeklyOutcome.ok) {
          entry.weekly = weeklyOutcome.data;
        } else {
          entry.weekly = { skipped: false, error: weeklyOutcome.error };
          failedUsers += 1;
        }
      }
    }

    results.push(entry);
  }

  return {
    processedUsers: users.length,
    failedUsers,
    timestamp: new Date().toISOString(),
    results,
  };
}

let cronTask = null;

export function startCronScheduler() {
  if (cronTask) return cronTask;
  cronTask = cron.schedule('5 * * * *', async () => {
    try {
      await runScheduledAutomation({ mode: 'all' });
    } catch (err) {
      console.error('[LIFEOS AI] Cron execution error:', err.message);
    }
  });
  return cronTask;
}
