import {
  listGoalsByUser,
  findGoalById,
  createGoalWithMilestones,
  updateGoalWithMilestones,
  deleteGoalRow,
} from '../repositories/goalRepository.js';
import { listTasksByUser } from '../repositories/taskRepository.js';
import {
  findApprovedActionById,
  createApprovalRow,
} from '../repositories/opsRepository.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { upsertMemory } from '../services/memoryService.js';

export const getGoals = asyncHandler(async (req, res) => {
  const [goals, tasks] = await Promise.all([
    listGoalsByUser(req.user.id),
    listTasksByUser(req.user.id, { limit: 1000, populateGoal: false }),
  ]);

  const enriched = goals.map((goal) => {
    const goalTasks = tasks.filter((t) => t.goalId && String(t.goalId) === String(goal.id));
    const completed = goalTasks.filter((t) => t.status === 'completed').length;
    const rate = goalTasks.length > 0 ? Math.round((completed / goalTasks.length) * 100) : 0;
    return {
      ...goal,
      totalTasks: goalTasks.length,
      completedTasks: completed,
      progressPercentage: rate,
    };
  });

  res.status(200).json({
    success: true,
    data: { goals: enriched },
  });
});

export const createGoal = asyncHandler(async (req, res) => {
  const body = req.validatedBody;
  const goal = await createGoalWithMilestones({
    userId: req.user.id,
    title: body.title,
    description: body.description || '',
    category: body.category || 'career',
    deadline: body.deadline || null,
    priority: body.priority || 'high',
    weeklyTargetMinutes: body.weeklyTargetMinutes || 300,
    milestones: body.milestones || [],
  });

  await upsertMemory({
    userId: req.user.id,
    category: 'Goals',
    content: `Goal: ${goal.title}`,
    source: 'manual',
    confidence: 1,
    importance: goal.priority === 'critical' || goal.priority === 'high' ? 9 : 7,
    verified: true,
  });

  res.status(201).json({
    success: true,
    data: { goal },
  });
});

export const updateGoal = asyncHandler(async (req, res) => {
  const body = req.validatedBody;
  const updated = await updateGoalWithMilestones(req.user.id, req.params.id, body);
  if (!updated) {
    throw new AppError('Goal not found', 404, 'NOT_FOUND');
  }

  res.status(200).json({
    success: true,
    data: { goal: updated },
  });
});

export const deleteGoal = asyncHandler(async (req, res) => {
  const goal = await findGoalById(req.user.id, req.params.id);
  if (!goal) {
    throw new AppError('Goal not found', 404, 'NOT_FOUND');
  }

  const isImportant = ['high', 'critical'].includes(goal.priority) && goal.status === 'active';
  const confirmed = req.query.confirm === 'true' || req.body?.confirm === 'DELETE_GOAL';
  const approvalId = req.query.approvalId || req.body?.approvalId;

  let hasApproval = confirmed;
  if (!hasApproval && approvalId) {
    const approval = await findApprovedActionById(req.user.id, approvalId, 'delete_important_goal');
    if (approval) hasApproval = true;
  }

  if (isImportant && !hasApproval) {
    const approval = await createApprovalRow({
      userId: req.user.id,
      action: 'delete_important_goal',
      description: `Confirm deletion of active ${goal.priority}-priority goal "${goal.title}"`,
      payload: { goalId: String(goal.id), title: goal.title },
    });

    return res.status(403).json({
      success: false,
      code: 'APPROVAL_REQUIRED',
      error: 'Deleting an active high-priority goal requires explicit confirmation or approval.',
      data: { approval },
    });
  }

  await deleteGoalRow(req.user.id, goal.id);
  res.status(200).json({
    success: true,
    data: { deletedId: goal.id },
  });
});
