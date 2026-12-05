import { createApprovalRow } from '../repositories/opsRepository.js';
import { addDaysToDateKey, dateAtLocalTimeInTimezone, getDateKeyInTimezone } from '../utils/dateTime.js';

export async function executeRoadmapPersistence({
  user,
  goalTitle,
  goalDescription = '',
  durationDays = 30,
  roadmap,
  runTool,
  existingGoal = null,
}) {
  const userId = user.id || user._id;
  const timezone = user.timezone || 'UTC';
  const startDate = new Date();
  const startDateKey = getDateKeyInTimezone(startDate, timezone);
  const endDate = dateAtLocalTimeInTimezone(addDaysToDateKey(startDateKey, durationDays), 18, 0, timezone);

  let goal = existingGoal;
  if (!goal) {
    const goalRes = await runTool('goalManager', {
      action: 'create',
      goal: {
        title: goalTitle.slice(0, 200),
        description: goalDescription || roadmap.summary,
        category: roadmap.goalCategory || 'career',
        deadline: endDate.toISOString(),
        priority: 'high',
        status: 'active',
        weeklyTargetMinutes: (user?.profile?.dailyAvailableMinutes || 90) * 5,
        milestones: (roadmap.milestones || []).map((m) => ({
          title: m.title,
          description: m.description || '',
          targetDate: dateAtLocalTimeInTimezone(addDaysToDateKey(startDateKey, m.targetDayOffset || 14), 18, 0, timezone).toISOString(),
          completed: false,
        })),
      },
    });
    goal = goalRes?.data?.goal;
    if (!goal) {
      throw new Error(goalRes?.record?.error || 'Failed to persist goal');
    }

    await runTool('memoryStore', {
      action: 'upsert',
      category: 'Goals',
      content: `Active goal: ${goal.title} (target: ${durationDays} days)`,
      source: 'agent_extracted',
      confidence: 0.95,
      importance: 9,
      verified: true,
    });
  }

  const planRes = await runTool('planSaver', {
    action: 'save_plan',
    goalId: String(goal.id || goal._id),
    title: roadmap.planTitle,
    summary: roadmap.summary,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    tasks: roadmap.dailyTasks,
    weeklyTargets: roadmap.weeklyTargets,
  });

  const savedPlanId = planRes?.data?.plan?.id ? String(planRes.data.plan.id) : null;

  const taskDocs = (roadmap.dailyTasks || []).map((t) => {
    const due = dateAtLocalTimeInTimezone(addDaysToDateKey(startDateKey, t.dayOffset || 0), 18, 0, timezone);
    return {
      goalId: String(goal.id || goal._id),
      planId: savedPlanId,
      title: t.title,
      description: t.description || '',
      duration: t.duration || 45,
      priority: t.priority || 'medium',
      dueDate: due.toISOString(),
      source: 'agent',
    };
  });

  const tasksRes = await runTool('taskManager', {
    action: 'create_batch',
    tasks: taskDocs,
  });

  const createdTasks = tasksRes?.data?.tasks || [];

  let reminderRes = null;
  if (createdTasks.length > 0) {
    const firstTask = createdTasks[0];
    const remindAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    reminderRes = await runTool('reminderScheduler', {
      action: 'create_reminder',
      taskId: String(firstTask.id || firstTask._id),
      title: `Start: ${firstTask.title}`,
      message: `Scheduled ${firstTask.duration}-min focus block for your goal "${goal.title}".`,
      scheduledAt: remindAt.toISOString(),
      timezone: user.timezone || 'UTC',
      dedupeKey: `plan_start_${savedPlanId || goal.id}`,
    });
  }

  const notifRes = await runTool('reminderScheduler', {
    action: 'create_notification',
    title: 'New AI Roadmap Ready',
    message: `Created "${roadmap.planTitle}" with ${createdTasks.length} scheduled tasks.`,
    notificationType: 'daily_plan',
    dedupeKey: `plan_created_${savedPlanId || Date.now()}`,
  });

  return {
    goal,
    plan: planRes?.data?.plan || null,
    tasksCreated: createdTasks.length,
    tasks: createdTasks,
    reminder: reminderRes?.data?.reminder || null,
    notification: notifRes?.data?.notification || null,
  };
}

export async function createSensitiveApproval({
  userId,
  agentRunId,
  action,
  description,
  payload = {},
}) {
  return createApprovalRow({
    userId,
    agentRunId,
    action,
    description,
    payload,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
}
