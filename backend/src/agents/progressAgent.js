import { recordDailyProgressSnapshot } from '../services/progressService.js';

export async function analyzeUserProgress({ userId, timezone = 'UTC', days = 14, runTool }) {
  const progressResult = await runTool('calculateProgress', { days });
  const stats = progressResult?.data;

  await recordDailyProgressSnapshot({ userId, timezone });

  const insights = [];
  if (stats) {
    if (stats.totalTasks === 0) {
      insights.push('No tasks scheduled yet. Create a goal or ask LIFEOS to build your plan.');
    } else {
      insights.push(
        `Overall completion rate is ${stats.overallCompletionRate}% (${stats.completedCount}/${stats.totalTasks} tasks).`
      );
      if (stats.currentStreak > 0) {
        insights.push(`Active consistency streak: ${stats.currentStreak} day(s).`);
      }
      if (stats.overdueCount > 0 || stats.missedCount > 0) {
        insights.push(
          `Detected ${stats.overdueCount} overdue and ${stats.missedCount} missed task(s) requiring schedule adjustment.`
        );
      }
      if (stats.weeklyComparison?.prevWeekTotal > 0) {
        const delta = stats.weeklyComparison.delta;
        insights.push(
          `Weekly performance ${delta >= 0 ? 'improved' : 'declined'} by ${Math.abs(delta)}% compared to last week.`
        );
      }
    }
  }

  return {
    stats,
    insights,
  };
}
