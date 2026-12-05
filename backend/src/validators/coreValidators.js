import { z } from 'zod';

export const createGoalSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional().default(''),
  category: z.enum(['study', 'career', 'fitness', 'finance', 'productivity', 'personal']).optional().default('career'),
  deadline: z.string().datetime().or(z.string().min(4)).nullable().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional().default('high'),
  weeklyTargetMinutes: z.number().int().min(30).max(4200).optional().default(300),
  milestones: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(160),
        description: z.string().max(400).optional().default(''),
        targetDate: z.string().nullable().optional(),
        completed: z.boolean().optional().default(false),
      })
    )
    .optional()
    .default([]),
});

export const updateGoalSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  category: z.enum(['study', 'career', 'fitness', 'finance', 'productivity', 'personal']).optional(),
  deadline: z.string().nullable().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  status: z.enum(['active', 'paused', 'completed', 'archived']).optional(),
  weeklyTargetMinutes: z.number().int().min(30).max(4200).optional(),
  milestones: z
    .array(
      z.object({
        id: z.string().optional(),
        _id: z.string().optional(),
        title: z.string().trim().min(2).max(160),
        description: z.string().max(400).optional().default(''),
        targetDate: z.string().nullable().optional(),
        completed: z.boolean().optional().default(false),
      })
    )
    .optional(),
});

export const generatePlanSchema = z.object({
  goalId: z.string().optional(),
  goalTitle: z.string().trim().min(3).max(240).optional(),
  durationDays: z.number().int().min(7).max(365).optional().default(30),
});

export const createTaskSchema = z.object({
  goalId: z.string().nullable().optional(),
  planId: z.string().nullable().optional(),
  title: z.string().trim().min(2).max(240),
  description: z.string().trim().max(1500).optional().default(''),
  duration: z.number().int().min(5).max(600).optional().default(45),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional().default('medium'),
  dueDate: z.string().optional(),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(240).optional(),
  description: z.string().trim().max(1500).optional(),
  duration: z.number().int().min(5).max(600).optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  dueDate: z.string().optional(),
  status: z.enum(['pending', 'in_progress', 'completed', 'missed', 'rescheduled']).optional(),
});

export const agentRunSchema = z.object({
  request: z.string().trim().min(2, 'Please enter a request for LIFEOS AI').max(2000),
  goalId: z.string().nullable().optional(),
});

export const createReminderSchema = z.object({
  taskId: z.string().nullable().optional(),
  title: z.string().trim().min(2).max(200),
  message: z.string().trim().max(500).optional().default(''),
  scheduledAt: z.string().min(4),
});

export const updateReminderSchema = z.object({
  status: z.enum(['pending', 'sent', 'dismissed', 'cancelled']).optional(),
  scheduledAt: z.string().optional(),
});
