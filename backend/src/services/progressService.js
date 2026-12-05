import { listTasksByUser } from '../repositories/taskRepository.js';
import { listGoalsByUser } from '../repositories/goalRepository.js';
import { upsertDailyProgressSnapshot } from '../repositories/progressRepository.js';
import { addDaysToDateKey, dateAtLocalTimeInTimezone, endOfDayInTimezone, getDateKeyInTimezone, startOfDayInTimezone } from '../utils/dateTime.js';

export function toDateKey(date = new Date(), timezone = 'UTC') {
  return getDateKeyInTimezone(date, timezone);
}

export function startOfDayUTC(date = new Date()) {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

export function endOfDayUTC(date = new Date()) {
  const d = new Date(date);
  d.setUTCHours(23, 59, 59, 999);
  return d;
}

export async function computeUserProgress({ userId, days = 14, timezone = 'UTC' }) {
  const now = new Date();
  const todayKey = toDateKey(now, timezone);
  const todayStart = startOfDayInTimezone(todayKey, timezone);
  const todayEnd = endOfDayInTimezone(todayKey, timezone);
  const lookbackStartKey = addDaysToDateKey(todayKey, -(days - 1));
  const previousWeekStart = startOfDayInTimezone(addDaysToDateKey(todayKey, -13), timezone);
  const thisWeekStart = startOfDayInTimezone(addDaysToDateKey(todayKey, -6), timezone);

  const [allTasks, activeGoals] = await Promise.all([
    listTasksByUser(userId, { limit: 1000, populateGoal: false }),
    listGoalsByUser(userId, { status: 'active' }),
  ]);

  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter((t) => t.status === 'completed');
  const missedTasks = allTasks.filter((t) => t.status === 'missed');
  const overdueTasks = allTasks.filter(
    (t) => ['pending', 'in_progress', 'rescheduled'].includes(t.status) && new Date(t.dueDate) < todayStart
  );

  const todayTasks = allTasks.filter((t) => {
    const due = new Date(t.dueDate);
    return due >= todayStart && due <= todayEnd;
  });
  const todayCompleted = todayTasks.filter((t) => t.status === 'completed').length;
  const dailyCompletionRate = todayTasks.length > 0 ? Math.round((todayCompleted / todayTasks.length) * 100) : 0;
  const overallCompletionRate = totalTasks > 0 ? Math.round((completedTasks.length / totalTasks) * 100) : 0;

  const thisWeekTasks = allTasks.filter((t) => {
    const due = new Date(t.dueDate);
    return due >= thisWeekStart && due <= todayEnd;
  });
  const thisWeekDone = thisWeekTasks.filter((t) => t.status === 'completed').length;
  const thisWeekRate = thisWeekTasks.length > 0 ? Math.round((thisWeekDone / thisWeekTasks.length) * 100) : 0;

  const prevWeekTasks = allTasks.filter((t) => {
    const due = new Date(t.dueDate);
    return due >= previousWeekStart && due < thisWeekStart;
  });
  const prevWeekDone = prevWeekTasks.filter((t) => t.status === 'completed').length;
  const prevWeekRate = prevWeekTasks.length > 0 ? Math.round((prevWeekDone / prevWeekTasks.length) * 100) : 0;

  const dailyMap = new Map();
  for (let i = 0; i < days; i += 1) {
    const key = addDaysToDateKey(lookbackStartKey, i);
    dailyMap.set(key, { date: key, label: key.slice(5), total: 0, completed: 0, missed: 0, completionRate: 0 });
  }

  for (const task of allTasks) {
    const key = toDateKey(task.dueDate, timezone);
    const bucket = dailyMap.get(key);
    if (!bucket) continue;
    bucket.total += 1;
    if (task.status === 'completed') bucket.completed += 1;
    if (task.status === 'missed' || (['pending', 'in_progress', 'rescheduled'].includes(task.status) && new Date(task.dueDate) < todayStart)) {
      bucket.missed += 1;
    }
  }

  const dailySeries = Array.from(dailyMap.values()).map((bucket) => ({
    ...bucket,
    completionRate: bucket.total > 0 ? Math.round((bucket.completed / bucket.total) * 100) : 0,
  }));
  const completedDates = new Set(completedTasks.map((t) => toDateKey(t.completedAt || t.dueDate, timezone)));
  let currentStreak = 0;
  let cursorKey = completedDates.has(todayKey) ? todayKey : addDaysToDateKey(todayKey, -1);
  while (completedDates.has(cursorKey)) {
    currentStreak += 1;
    cursorKey = addDaysToDateKey(cursorKey, -1);
  }

  let consecutiveMissedDays = 0;
  for (let i = dailySeries.length - 1; i >= 0; i -= 1) {
    const entry = dailySeries[i];
    if (entry.date === todayKey) continue;
    if (entry.total > 0 && entry.completed === 0) consecutiveMissedDays += 1;
    else if (entry.completed > 0) break;
  }

  const goalBreakdown = activeGoals.map((goal) => {
    const goalTasks = allTasks.filter((t) => t.goalId && String(t.goalId) === String(goal.id));
    const goalDone = goalTasks.filter((t) => t.status === 'completed').length;
    return {
      goalId: String(goal.id), title: goal.title, priority: goal.priority,
      totalTasks: goalTasks.length, completedTasks: goalDone,
      completionRate: goalTasks.length > 0 ? Math.round((goalDone / goalTasks.length) * 100) : 0,
    };
  });

  const decliningTrend = (prevWeekTasks.length > 0 && thisWeekRate < prevWeekRate - 15) || consecutiveMissedDays >= 2 || overdueTasks.length >= 3 || missedTasks.length >= 2;
  return {
    totalTasks, completedCount: completedTasks.length, missedCount: missedTasks.length, overdueCount: overdueTasks.length,
    overdueTasks: overdueTasks.slice(0, 15).map((t) => ({
      _id: String(t.id), id: String(t.id), title: t.title, dueDate: t.dueDate,
      duration: t.duration, priority: t.priority, goalId: t.goalId ? String(t.goalId) : null,
    })),
    todaySummary: { total: todayTasks.length, completed: todayCompleted, completionRate: dailyCompletionRate },
    weeklyComparison: {
      thisWeekTotal: thisWeekTasks.length, thisWeekCompleted: thisWeekDone, thisWeekRate,
      prevWeekTotal: prevWeekTasks.length, prevWeekCompleted: prevWeekDone, prevWeekRate,
      delta: thisWeekRate - prevWeekRate,
    },
    overallCompletionRate, currentStreak, consecutiveMissedDays, decliningTrend, goalBreakdown, dailySeries,
  };
}

export async function recordDailyProgressSnapshot({ userId, timezone = 'UTC' }) {
  const stats = await computeUserProgress({ userId, days: 7, timezone });
  const today = toDateKey(new Date(), timezone);
  return upsertDailyProgressSnapshot({
    userId, date: today, completedTasks: stats.todaySummary.completed,
    totalTasks: stats.todaySummary.total, missedTasks: stats.overdueCount,
    completionRate: stats.todaySummary.completionRate, streak: stats.currentStreak,
  });
}
