import { listPlansByUser, findPlanById } from '../repositories/planRepository.js';
import { findGoalById } from '../repositories/goalRepository.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { runOrchestrator } from '../agents/orchestrator.js';
import { executeToolWithRetry } from '../tools/toolRegistry.js';
import { computeUserProgress } from '../services/progressService.js';
import { adaptUserPlanAndTasks } from '../agents/adaptationAgent.js';
import { retrieveRelevantMemories } from '../services/memoryService.js';

export const getPlans = asyncHandler(async (req, res) => {
  const plans = await listPlansByUser(req.user.id, 20);
  res.status(200).json({
    success: true,
    data: { plans },
  });
});

export const getPlanById = asyncHandler(async (req, res) => {
  const plan = await findPlanById(req.user.id, req.params.id);
  if (!plan) {
    throw new AppError('Plan not found', 404, 'NOT_FOUND');
  }

  res.status(200).json({
    success: true,
    data: { plan },
  });
});

export const generatePlan = asyncHandler(async (req, res) => {
  const { goalId, goalTitle, durationDays } = req.validatedBody;
  let promptText = goalTitle || '';

  if (goalId) {
    const goal = await findGoalById(req.user.id, goalId);
    if (!goal) throw new AppError('Goal not found', 404, 'NOT_FOUND');
    promptText = `Create a personalized ${durationDays}-day roadmap and daily tasks for my goal: ${goal.title}. ${goal.description || ''}`;
  } else if (!promptText) {
    throw new AppError('Provide either goalId or goalTitle', 400, 'VALIDATION_ERROR');
  } else {
    promptText = `Create a ${durationDays}-day plan for: ${promptText}`;
  }

  const { agentRun } = await runOrchestrator({
    user: req.user,
    request: promptText,
    goalId: goalId || null,
    intentOverride: 'goal_planning',
  });

  res.status(201).json({
    success: true,
    data: {
      agentRun,
      plan: agentRun.result?.plan || null,
      goal: agentRun.result?.goal || null,
      tasksCreated: agentRun.result?.tasksCreated || 0,
    },
  });
});

export const adaptActivePlans = asyncHandler(async (req, res) => {
  const progressStats = await computeUserProgress({ userId: req.user.id, days: 14, timezone: req.user.timezone });
  const memories = await retrieveRelevantMemories({
    userId: req.user.id,
    query: 'schedule limitations time hours',
    limit: 6,
  });

  const runTool = (toolName, input) =>
    executeToolWithRetry({
      toolName,
      input,
      context: { userId: req.user.id, timezone: req.user.timezone || 'UTC' },
    });

  const adapted = await adaptUserPlanAndTasks({
    user: req.user,
    progressStats,
    memories,
    runTool,
    reasonHint: req.body?.reason || 'Manual adaptation requested',
  });

  res.status(200).json({
    success: true,
    data: adapted,
  });
});
