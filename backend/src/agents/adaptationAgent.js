import { z } from 'zod';
import { generateStructuredJSON } from '../services/geminiService.js';
import { addDaysToDateKey, dateAtLocalTimeInTimezone, getDateKeyInTimezone, startOfDayInTimezone } from '../utils/dateTime.js';
import {
  findOverdueTasksForAdaptation,
  findUpcomingPendingTasks,
  updateTaskRow,
} from '../repositories/taskRepository.js';

const adaptationDecisionSchema = z.object({
  diagnosis: z.string().min(5).max(500),
  strategy: z.enum(['reduce_load', 'reschedule_spread', 'split_sessions', 'maintain']),
  recommendedDailyMinutes: z.number().int().min(20).max(360),
  explanation: z.string().min(10).max(800),
});

export async function adaptUserPlanAndTasks({
  user,
  progressStats,
  memories = [],
  runTool,
  reasonHint = '',
}) {
  const userId = user.id || user._id;
  const activePlanRes = await runTool('planSaver', { action: 'get_active_plan' });
  const activePlan = activePlanRes?.data?.plan || null;

  const userBudget = user?.profile?.dailyAvailableMinutes || 90;
  const timezone = user.timezone || 'UTC';
  const midnightIso = startOfDayInTimezone(new Date(), timezone).toISOString();
  const overdueTasks = await findOverdueTasksForAdaptation(userId, midnightIso, 12);

  const missedOrOverdueCount = overdueTasks.length + (progressStats?.missedCount || 0);
  const completionRate = progressStats?.overallCompletionRate ?? 100;
  const needsReduction =
    missedOrOverdueCount >= 2 ||
    (progressStats?.consecutiveMissedDays || 0) >= 2 ||
    completionRate < 55;

  let decision = {
    diagnosis: needsReduction
      ? `Detected ${missedOrOverdueCount} missed/overdue tasks and ${progressStats?.consecutiveMissedDays || 0} consecutive missed day(s). Current daily load appears heavier than available bandwidth.`
      : 'Workload is manageable, with minor rescheduling needed for pending items.',
    strategy: needsReduction ? 'reduce_load' : 'reschedule_spread',
    recommendedDailyMinutes: needsReduction ? Math.max(25, Math.round(userBudget * 0.7)) : userBudget,
    explanation: needsReduction
      ? `Reduced daily focus block duration by ~30% and redistributed ${overdueTasks.length} overdue task(s) across the next 4 days while keeping high-priority deadlines intact.`
      : `Redistributed ${overdueTasks.length} overdue task(s) into upcoming open slots.`,
  };

  if (overdueTasks.length > 0 || needsReduction) {
    const aiRes = await generateStructuredJSON({
      systemInstruction:
        'You are the LIFEOS Adaptation Agent. Analyze missed/overdue tasks and user limitations, then recommend a realistic workload adjustment without repeating the same overloaded schedule.',
      prompt: `User request/hint: "${reasonHint || 'Adapt my schedule'}"
User daily budget: ${userBudget} mins
Completion rate: ${completionRate}%
Consecutive missed days: ${progressStats?.consecutiveMissedDays || 0}
Overdue/missed tasks count: ${missedOrOverdueCount}
User memories: ${memories.map((m) => `[${m.category}] ${m.content}`).join(' | ') || 'None'}
Return JSON: { diagnosis, strategy ("reduce_load"|"reschedule_spread"|"split_sessions"|"maintain"), recommendedDailyMinutes, explanation }`,
      schema: adaptationDecisionSchema,
      user,
      maxOutputTokens: 450,
      temperature: 0.2,
    });

    if (aiRes.ok) {
      decision = aiRes.data;
    }
  }

  // Real PostgreSQL redistribution of missed/overdue tasks across upcoming days
  const rescheduledTasks = [];
  const now = new Date();
  let todayKey = getDateKeyInTimezone(now, timezone);
  let today = dateAtLocalTimeInTimezone(todayKey, 18, 0, timezone);
  if (today <= now) {
    todayKey = addDaysToDateKey(todayKey, 1);
    today = dateAtLocalTimeInTimezone(todayKey, 18, 0, timezone);
  }

  for (let i = 0; i < overdueTasks.length; i += 1) {
    const task = overdueTasks[i];
    const dayOffset = (i % 4) + 1;
    const nextDue = dateAtLocalTimeInTimezone(addDaysToDateKey(todayKey, dayOffset), 18, 0, timezone);
    const adjustedDuration =
      decision.strategy === 'reduce_load' || decision.strategy === 'split_sessions'
        ? Math.max(20, Math.min(task.duration, Math.round(decision.recommendedDailyMinutes * 0.75)))
        : task.duration;

    const updated = await runTool('taskManager', {
      action: 'update',
      taskId: String(task.id || task._id),
      updates: {
        dueDate: nextDue.toISOString(),
        duration: adjustedDuration,
        status: 'rescheduled',
        rescheduleCount: (task.rescheduleCount || 0) + 1,
        source: 'adaptation',
      },
    });

    if (updated?.data?.task) {
      rescheduledTasks.push(updated.data.task);
    }
  }

  // Trim upcoming pending tasks if load reduction was selected
  const upcomingTasks = await findUpcomingPendingTasks(userId, today.toISOString(), 6);
  let trimmedCount = 0;
  if (decision.strategy === 'reduce_load') {
    for (const t of upcomingTasks) {
      if (t.duration > decision.recommendedDailyMinutes) {
        await updateTaskRow(userId, t.id, { duration: decision.recommendedDailyMinutes });
        trimmedCount += 1;
      }
    }
  }

  let updatedPlan = null;
  if (activePlan) {
    const adjustedPlanTasks = (activePlan.tasks || []).map((item) => ({
      ...item,
      duration:
        decision.strategy === 'reduce_load'
          ? Math.min(item.duration || 45, decision.recommendedDailyMinutes)
          : item.duration,
    }));

    const planUpdateRes = await runTool('planSaver', {
      action: 'update_plan',
      planId: String(activePlan.id || activePlan._id),
      tasks: adjustedPlanTasks,
      adaptationReason: `${decision.diagnosis} ${decision.explanation}`,
    });
    updatedPlan = planUpdateRes?.data?.plan || null;
  }

  await runTool('reminderScheduler', {
    action: 'create_notification',
    title: 'Schedule Adapted Automatically',
    message: decision.explanation,
    notificationType: 'adaptation',
    dedupeKey: `adapt_${new Date().toISOString().slice(0, 10)}_${rescheduledTasks.length}`,
  });

  return {
    decision,
    rescheduledCount: rescheduledTasks.length,
    trimmedCount,
    updatedPlan,
    rescheduledTasks,
  };
}
