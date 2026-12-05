import {
  listTasksByUser,
  createTaskRow,
  updateTaskRow,
  deleteTaskRow,
} from '../repositories/taskRepository.js';
import { findGoalById } from '../repositories/goalRepository.js';
import { findPlanById } from '../repositories/planRepository.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { recordDailyProgressSnapshot } from '../services/progressService.js';

export const getTasks = asyncHandler(async (req, res) => {
  const tasks = await listTasksByUser(req.user.id, {
    status: req.query.status,
    goalId: req.query.goalId,
    date: req.query.date,
    limit: 150,
    populateGoal: true,
  });

  res.status(200).json({
    success: true,
    data: { tasks },
  });
});

export const createTask = asyncHandler(async (req, res) => {
  const body = req.validatedBody;
  if (body.goalId) {
    const ownedGoal = await findGoalById(req.user.id, body.goalId);
    if (!ownedGoal) throw new AppError('Goal not found', 404, 'NOT_FOUND');
  }
  if (body.planId) {
    const ownedPlan = await findPlanById(req.user.id, body.planId);
    if (!ownedPlan) throw new AppError('Plan not found', 404, 'NOT_FOUND');
  }

  const task = await createTaskRow({
    userId: req.user.id,
    goalId: body.goalId || null,
    planId: body.planId || null,
    title: body.title,
    description: body.description || '',
    duration: body.duration || 45,
    priority: body.priority || 'medium',
    dueDate: body.dueDate ? new Date(body.dueDate) : new Date(),
    source: 'manual',
  });

  await recordDailyProgressSnapshot({ userId: req.user.id, timezone: req.user.timezone });

  res.status(201).json({
    success: true,
    data: { task },
  });
});

export const updateTask = asyncHandler(async (req, res) => {
  const body = req.validatedBody;
  const patch = {};
  if (body.title !== undefined) patch.title = body.title;
  if (body.description !== undefined) patch.description = body.description;
  if (body.duration !== undefined) patch.duration = body.duration;
  if (body.priority !== undefined) patch.priority = body.priority;
  if (body.dueDate !== undefined) patch.dueDate = new Date(body.dueDate);
  if (body.status !== undefined) {
    patch.status = body.status;
    patch.completedAt = body.status === 'completed' ? new Date() : null;
  }

  const task = await updateTaskRow(req.user.id, req.params.id, patch);
  if (!task) {
    throw new AppError('Task not found', 404, 'NOT_FOUND');
  }

  await recordDailyProgressSnapshot({ userId: req.user.id, timezone: req.user.timezone });

  res.status(200).json({
    success: true,
    data: { task },
  });
});

export const deleteTask = asyncHandler(async (req, res) => {
  const deleted = await deleteTaskRow(req.user.id, req.params.id);
  if (!deleted) {
    throw new AppError('Task not found', 404, 'NOT_FOUND');
  }
  await recordDailyProgressSnapshot({ userId: req.user.id, timezone: req.user.timezone });

  res.status(200).json({
    success: true,
    data: { deletedId: deleted.id },
  });
});
