import { asyncHandler } from '../utils/errors.js';
import { computeUserProgress } from '../services/progressService.js';

export const getProgress = asyncHandler(async (req, res) => {
  const days = Math.min(90, Math.max(7, Number(req.query.days) || 14));
  const stats = await computeUserProgress({ userId: req.user.id, days, timezone: req.user.timezone });

  res.status(200).json({
    success: true,
    data: stats,
  });
});

export const getWeeklyProgress = asyncHandler(async (req, res) => {
  const stats = await computeUserProgress({ userId: req.user.id, days: 7, timezone: req.user.timezone });

  res.status(200).json({
    success: true,
    data: {
      weeklyComparison: stats.weeklyComparison,
      dailySeries: stats.dailySeries,
      currentStreak: stats.currentStreak,
      decliningTrend: stats.decliningTrend,
      goalBreakdown: stats.goalBreakdown,
    },
  });
});
